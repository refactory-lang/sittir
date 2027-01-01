# `packages/codegen/src/transpile` — Function Glossary

Per-function reference for `packages/codegen/src/transpile/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/codegen/src/transpile/tree-sitter-cli.ts::TreeSitterCliManifest`

```text
The fields read from codegen's tree-sitter-cli `package.json`: where it is,
its version, and its bins.
```

### `packages/codegen/src/transpile/tree-sitter-cli.ts::treeSitterCliManifest`

```text
Reads codegen's own tree-sitter-cli manifest. Resolution is relative to
codegen, never the working directory, so a grammar package anywhere on disk
runs the same CLI version.
```

### `packages/codegen/src/transpile/tree-sitter-cli.ts::treeSitterCliPath`

```text
The `tree-sitter` bin of that manifest.
```

### `packages/codegen/src/transpile/tree-sitter-cli.ts::treeSitterCliVersion`

```text
The version of the CLI that `runTreeSitterCli` runs, from the same manifest.
It is part of the grammar hash: a different CLI can build different tables
from the same grammar, so its conflicts must be derived again.
```

### `packages/codegen/src/transpile/tree-sitter-cli.ts::WASM_TOOLCHAINS`

The two toolchains `tree-sitter build --wasm` compiles a parser with: wasi-sdk and binaryen, each with the variable that points the CLI at a toolchain of one's own instead of the one it installs (`TREE_SITTER_WASI_SDK_PATH`, `TREE_SITTER_BINARYEN_PATH`) and the executable the CLI runs from that directory's `bin` (`clang`, `wasm-opt`).

### `packages/codegen/src/transpile/tree-sitter-cli.ts::TOOLCHAIN_VERSION_FILE`

The file in a cached toolchain's directory that names its version. The CLI writes it when it installs a toolchain, and replaces a cached toolchain whose version is not the one it pins. A toolchain named by its variable has none: the CLI runs its executable without checking a version.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::TOOLCHAIN_PROBE_GRAMMAR`

The smallest grammar that builds: one rule matching `x`. Building its wasm makes the CLI install whatever toolchain it is missing.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::treeSitterCacheDir`

Where the CLI caches its toolchains, resolved as it resolves it: `$XDG_CACHE_HOME/tree-sitter` when that is an absolute path, otherwise `~/.cache/tree-sitter`, and `AppData/Local/tree-sitter` under the home directory on Windows.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::ToolchainSource`

Where a toolchain's version is read from (`path`) and how (`read`, which gives `undefined` when the path is missing).

### `packages/codegen/src/transpile/tree-sitter-cli.ts::toolchainSource`

A toolchain's `ToolchainSource`. When its variable names a directory, the executable the CLI runs from there, read by `executableVersion`. Otherwise its `TOOLCHAIN_VERSION_FILE` under `treeSitterCacheDir`, read as its trimmed contents.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::executableVersion`

The first line an executable prints for `--version`. An executable that fails to run gives `<path> --version failed`, which no working toolchain reports, so a broken one reads as a different toolchain rather than throwing.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::treeSitterToolchain`

What builds a parser, as a list: the CLI version, then each toolchain's name and version (`toolchainSource`). It is the one derivation of that fact: `treeSitterToolchainIdentity` joins it, `ensureUpstreamWasm` hashes it into the upstream key and writes it beside the key in `.smtree/upstream.json`, and verification compares that committed list with this one (`toolchainMove`). It only reads: a missing version file or executable stands in as `<toolchain>: no <path>`, which no recorded list can contain, because every generation installs the toolchain before it fingerprints (`ensureWasmToolchain`). A check on a checkout without the toolchain therefore reads as stale, never as current, and does not throw.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::treeSitterToolchainIdentity`

`treeSitterToolchain` as one string, joined by NUL. The upstream digest (`upstreamDigest`) hashes it, so a parser built by another CLI or toolchain reads as stale.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::missingToolchains`

The `ToolchainSource` paths that do not exist, split by where they come from: `named` for a toolchain a variable names (its executable), `cached` for one the CLI installs (its version file).

### `packages/codegen/src/transpile/tree-sitter-cli.ts::wasmToolchainInstalled`

Whether every wasm toolchain is present (`missingToolchains` finds nothing). It is the one test of "installed": `ensureWasmToolchain` returns early on it, and verification skips the toolchain comparison without it (`toolchainMove`), since a toolchain that is not installed cannot have built anything here.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::installWasmToolchain`

Builds `TOOLCHAIN_PROBE_GRAMMAR` to wasm in a temporary directory, with the CLI's output shown, so the CLI downloads and installs the toolchains it is missing.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::ensureWasmToolchain`

Does nothing when `wasmToolchainInstalled`. Otherwise throws naming the executable when a toolchain named by its variable lacks it, without installing: the CLI never installs into a directory it was pointed at, so installing cannot help. Otherwise installs the cached toolchains when a version file is missing (`install`, by default `installWasmToolchain`), then throws naming each version file still missing. Whatever is about to fingerprint for a write calls it first, before `treeSitterToolchainIdentity` is read: `sourceFingerprint`, `ensureUpstreamWasm`, and `regenerateGrammars` in the tools, once per run. Verification never calls it.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::grammarRuntime`

The runtime tree-sitter starts to evaluate `grammar.js`: the one `TREE_SITTER_JS_RUNTIME` names, otherwise the host this process runs on, `node` or `bun`. The host is given by its bare name, which tree-sitter looks up on `PATH`: it also takes a path, but it chooses how to call a runtime by its name, and a path to Bun fails. Both runtimes evaluate a grammar to the same `grammar.json`, so the choice is not part of any fingerprint.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::treeSitterEnv`

The environment of every tree-sitter run: this process's own, with `TREE_SITTER_JS_RUNTIME` set to `grammarRuntime`.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::runTreeSitterCli`

Runs the tree-sitter CLI with `args` in `cwd` under the current runtime's binary, with the given stdio, in the parent's environment plus the runtime that evaluates the grammar (`treeSitterEnv`). It and `runTreeSitterCliCapturing` are the only ways to run the CLI; both resolve it through `treeSitterCliPath`. Which layer a run builds is the `grammar.js` in `cwd` (`scratch-entry.ts::withScratchEntry` makes one for layer 1), never a variable of the environment.

### `packages/codegen/src/transpile/compile-parser.ts::syncExternalScanner`

`tree-sitter generate` doesn't write a grammar's external scanner, and without it the WASM build fails with "Missing symbols" for the `tree_sitter_<lang>_external_scanner_*` functions. So upstream's `scanner.c` (`upstreamScannerDirOf`) and the headers it includes by a relative path are put in place before a build: in `.smtree/` for semmetree's parser, in the staging directory for the upstream judge.

A `scanner.c` that is already there stays: in `.smtree/` transpile wrote it (`copyExternalScannerSources`), and it may be the package's tracked copy. The headers are looked at in either case, since transpile doesn't copy them, and one that exists is never overwritten. It returns the scanner if it copied it, and every header the scanner includes.

### `packages/codegen/src/transpile/transpile-overrides.ts::transpileOverrides`

Writes a grammar package's `.smtree/` scaffolding for the tree-sitter CLI and returns the path of its `grammar.js`. Throws when the package has no `grammar.smtree.ts`. `outputDir` writes them into another folder, to compare them with the committed ones (`compile-parser.ts::generatedFromCurrentGrammar`).

- `grammar.js` is the one-line re-export of the package's top layer (`grammars.ts::topLayerPath`): `export { default } from '../grammar.bindings.ts';` where the package commits a generated layer, and `'../grammar.smtree.ts'` otherwise. The specifier is `posix.join('..', basename(topLayerPath))`: `.smtree/` always sits beside the layers, and an ES module specifier uses `/` on every platform. tree-sitter's loader reads `default?.grammar ?? grammar` from the module it imports and accepts only a `.js` or `.json` path, which is why the re-export exists. Because of it, tree-sitter's loader imports the top layer itself, which imports the layer below it, and the runtime that evaluates the grammar (`tree-sitter-cli.ts::grammarRuntime`) strips their types. The file never holds a copy of the grammar, so it cannot go stale; nothing needs to run between an edit to a layer and `tree-sitter generate`.
- `package.json` sets `"type": "module"`, so the re-export is loaded as an ES module, and carries the `name` tree-sitter reads to identify the grammar.
- `tree-sitter.json` is required for ABI 15; without it `generate` falls back to ABI 14.
- The external scanner sources are copied in (`copyExternalScannerSources`), and an empty `resolutions.json` is written when the package has none (`ensureConflictResolutions`), since the entry imports it.

The generated `tree-sitter.json` and `package.json` list the grammar's file types, from `upstreamFileTypes`, instead of an empty list.

### `packages/codegen/src/transpile/transpile-overrides.ts::copyExternalScannerSources`

Put the external scanner the transpiled grammar needs into `.smtree/src/`, resolving the upstream package from the grammar package (`packageRequire`).

When the upstream package ships a scanner (`upstreamScannerDirOf`), its sources are copied on every transpile, so a change upstream reaches a package that has the file already. The headers a scanner includes by a relative path lie outside `.smtree/`, and `compile-parser.ts::syncExternalScanner` puts them in place. Only `scanner.c`/`scanner.cc` are copied — `parser.c` and `grammar.json` are regenerated by tree-sitter. Where the grammar package keeps a tracked copy of a source (`TRACKED_SCANNER_COPIES`), that copy is taken in place of upstream's, and `checkTrackedScannerCopies` first refuses one made from another upstream version. Upstream's package is never patched: it is what each change is witnessed against.

When the upstream has no scanner, the grammar package's own `scanner.c` is taken, which replaces nothing and so names no upstream version. Where the package has none either, a stub (`stubScannerSource`) is written: semmetree's layout kinds are externals the scanner never emits, so a grammar that gains them still needs the `tree_sitter_<name>_external_scanner_*` symbols to link, both for the WASM build and the native crate.

#### body

```text
// Narrow to MODULE_NOT_FOUND — the upstream package being absent is
// expected; permission errors or a malformed package.json surface.
```

### `packages/codegen/src/transpile/transpile-overrides.ts::outputPath`

```text
/** Absolute path to the generated `.smtree/grammar.js`. */
```

### `packages/codegen/src/transpile/compile-parser.ts::copyRelativeScannerIncludes`

```text
/**
 * Mirrors any header the scanner reaches via a relative `#include "..."`
 * alongside the copied scanner, at the same relative position from the copied
 * scanner, following the copied headers' own relative includes in turn.
 * Same-directory includes and tree-sitter's own runtime headers are already
 * resolvable and don't need copying. A header already at its path is left alone:
 * a relative include can reach outside the generated directory, to a copy the
 * grammar package tracks (typescript's `common/scanner.h`). Returns the files
 * on those paths.
 */
```

### `packages/codegen/src/transpile/transpile-overrides.ts::module`

Scaffolding that lets the tree-sitter CLI run a package's grammar layers. The CLI loads `.smtree/grammar.js` with its own `grammar()`/`seq()`/`choice()` globals; that file re-exports the top layer, and the runtime that evaluates the grammar, `node` or `bun`, strips its types. The layers import the DSL and the upstream base grammar by relative path, so no stripped file lives under `node_modules`, where Node refuses to strip types. Every file a layer reaches must use erasable syntax only; each grammar's `tsconfig.grammar-smtree.json` enforces that.

### `packages/codegen/src/transpile/prune-grammar-json.ts::TreeSitterGrammarDoc`

The fields of a grammar that tree-sitter reads: a `grammar.json` document, or an evaluated grammar. `treeSitterPruned` prunes over them, and `evaluate-for-derivation.ts::grammarHash` hashes them.

### `packages/codegen/src/transpile/prune-grammar-json.ts::TreeSitterPrune`

`treeSitterPruned`'s result: the pruned grammar and the names it dropped.

### `packages/codegen/src/transpile/prune-grammar-json.ts::treeSitterPruned`

The grammar tree-sitter keeps: the doc without the rules nothing reaches, and without their `inline` and `conflicts` entries (`util/reachable-rules.ts::pruneOrphanedRules`).
The walk starts from every visible rule that isn't blank, and from the names the grammar references outside rule bodies: `extras`, `externals`, `precedences`, `supertypes` and `word`.
`conflicts` and `inline` don't root it: wire registers every visible-group mint there, so an orphaned mint would keep itself alive through its own bookkeeping entries.
Two populations are pruned: rules `injectPlaceholderHiddenRules` pre-registered for a placeholder that never deposited (a blank `_kw_<name>`, a blank alias mint for a member aliased in place, or a visible variant rule such as an unhoisted absent case), and enrich mints whose owner rule an override fully redeclares. Neither reaches parser.c or node-types.json.
A doc nothing is pruned from comes back as it is; otherwise the copy keeps the doc's key order.
`grammar.json` gets it after every generate (`pruneOrphanedPlaceholderRules`), and `evaluate-for-derivation.ts::grammarHash` hashes it, so a rule tree-sitter never receives can't move the resolutions' stamp.

### `packages/codegen/src/transpile/prune-grammar-json.ts::pruneOrphanedPlaceholderRules`

Rewrites `.smtree/src/grammar.json` as `treeSitterPruned` gives it, when it prunes anything, so grammar.json, semmetree's view of the parser, agrees with parser.c.
`compiler/canonical-rules.ts`'s `canonicalGrammar` calls the same `pruneOrphanedRules`, so the model and the parser drop the same names.

Called after every `tree-sitter generate` (`run-codegen.ts::runTreeSitterGenerate`).

### `packages/codegen/src/transpile/transpile-overrides.ts::writeFileIfChanged`

Content-aware write: skips a file that already holds identical bytes, so rerunning the scaffolding leaves the committed `.smtree/` files and their mtimes untouched.

#### body

```text
// Unreadable existing file — fall through and overwrite.
```

### `packages/codegen/src/transpile/transpile-overrides.ts::stubScannerSource`

C source for an external scanner that never produces a token: create/destroy/serialize/deserialize are no-ops and `scan` returns false. Symbol names use the grammar name, which is also the `wire({ name })` the parser is generated under.

### `packages/codegen/src/transpile/transpile-overrides.ts::checkTrackedScannerCopies`

Refuses a tracked scanner copy whose header doesn't name the installed upstream's version, naming both, or names none. A copy replaces upstream's file whole, so an upstream bump would otherwise be dropped without a word. A copy equal to the installed file passes with no version named: it is the header the first WASM build of a new package put there (`compile-parser.ts::syncExternalScanner`). Once upstream's file changes the two differ, and the copy is refused.

### `packages/codegen/src/transpile/conflict-summary.ts::ConflictInterpretation`

```text
One parse the LR builder could continue with at a conflicting state, as
`tree-sitter generate --json-summary` reports it: the rule (`variable_name`),
its production's symbols, and how far into that production the state sits
(`step_index`, `done`). Field names are tree-sitter's own, unchanged.
```

### `packages/codegen/src/transpile/conflict-summary.ts::ConflictOffer`

```text
A resolution tree-sitter offers for a conflict. `Precedence` and
`Associativity` name the rule(s) that would carry the precedence;
`AddConflict` names the rule set to list in the grammar's `conflicts`.
```

### `packages/codegen/src/transpile/conflict-summary.ts::ConflictReport`

```text
The first unresolved conflict `generate` found, under the summary's
`error.BuildTables.Conflict` key. `generate` stops at the first one, so each run
reports at most one.
```

### `packages/codegen/src/transpile/conflict-summary.ts::GenerateOutcome`

```text
What one `generate` run means to the conflict loop: `clean` (exit 0, tables
built, with the conflict sets the run called unnecessary, `unnecessaryConflictsOf`), `conflict` (a report to resolve), or `error` (anything else — a grammar
that fails to load or a table error that is not a conflict). An `error` is a
broken grammar, never something the loop resolves.
```

### `packages/codegen/src/transpile/conflict-summary.ts::GenerateSummary`

```text
The slice of the `--json-summary` object the loop reads: its `error`, beside
the `diagnostics` list the loop ignores.
```

### `packages/codegen/src/transpile/conflict-summary.ts::lastSummary`

```text
The summary is the last top-level JSON object on stderr: tree-sitter writes it
after anything the grammar printed while it was evaluated, and pretty-prints
it, so it starts at a line that is exactly `{` (`summaryStart`). Returns undefined when stderr
carries no parseable summary.
```

### `packages/codegen/src/transpile/conflict-summary.ts::parseGenerateOutcome`

```text
Classifies one `generate` run from its exit status and stderr. A failure with
no summary keeps the raw stderr as the error's summary so the caller can show
it.
```

### `packages/codegen/src/transpile/conflict-summary.ts::conflictKey`

```text
Identity of a conflict for the loop's "reported twice" test: the symbol
sequence, the lookahead, and each interpretation's rule, production and step.
The offered resolutions are excluded — the same conflict can list its offers
in any order.
```

### `packages/codegen/src/transpile/conflict-summary.ts::unnecessaryConflictsOf`

The conflict sets a clean run called unnecessary, read from the `UnnecessaryConflicts` diagnostics of the `--json-summary` the CLI prints (the same summary `lastSummary` finds for a failed run). A clean run with no such diagnostic gives `[]`; no summary at all (text only) also gives `[]`.

### `packages/codegen/src/transpile/conflict-summary.ts::summaryStart`

Where the JSON summary starts in `tree-sitter generate --json-summary` stderr: the last line that is exactly `{`, or -1 when there is none. Shared by `lastSummary` and `splitGenerateStderr`, so both read the same boundary.

### `packages/codegen/src/transpile/conflict-summary.ts::splitGenerateStderr`

Splits a clean `generate` run's stderr into what the grammar wrote while it was evaluated (`preamble`) and the closing JSON summary (`summary`), at `summaryStart`. Stderr with no summary is all preamble.

### `packages/codegen/src/transpile/derive-conflicts.ts::UpstreamContext`

```text
What the policy knows about upstream: the conflict sets upstream declared, and
the reshaping records' one-step edges toward each reshaped rule's upstream
source (`dsl/wire/derivation-records.ts::DerivationRecords`).
```

`baseNames` maps a bound name to the base name it stands for
(`dsl/bind.ts::baseNamesOf`), and is empty for the base grammar. It is kept
apart from `sourceEdges`: the edges are keyed by base names, and a bound
name may spell a base name for another rule (a clone that reuses the name a
rename freed), so one map over both would chain the wrong rule or cycle.

### `packages/codegen/src/transpile/derive-conflicts.ts::sourceChainOf`

The source chain of a name a report gives: a bound name with a base name of
its own steps to it first, then follows the base edges; any other name
follows the base edges from itself.

### `packages/codegen/src/transpile/derive-conflicts.ts::PolicyChoice`

```text
The policy's answer for one report: a resolution to record, or `unusable` when
no resolution the policy can apply was offered.
```

### `packages/codegen/src/transpile/derive-conflicts.ts::FailedGenerate`

```text
A `generate` run that did not come out clean: a conflict report or a build
error.
```

### `packages/codegen/src/transpile/derive-conflicts.ts::conflictReportOf`

```text
The conflict a failed run reports. During a derivation a build error is not a
conflict to resolve, so it throws: the grammar is broken.
```

### `packages/codegen/src/transpile/derive-conflicts.ts::DerivationResult`

How a derivation ended: `reused` when the saved section generated cleanly in one run with nothing reported unnecessary; `stale` with the failed outcome when a saved section carrying the current hash did not generate cleanly; `converged` with the draft (the resolutions and the withdrawn inherited sets) and the number of `generate` runs; or `unresolvable` with the reason (`repeated`, `no-usable-offer`, `cap`, or `dropped-set-returned` when the prune dropped or withdrew a set and the grammar conflicts again), the report that stopped it, and the resolutions gathered so far.

### `packages/codegen/src/transpile/derive-conflicts.ts::declaredUpstream`

```text
Whether a conflict's upstream sources (each rule mapped through
`sourceChain`), deduplicated, are exactly a set upstream declared. Two
variants of one upstream rule map to that rule once. A subset or superset of a
declared set is not upstream's choice.
```

### `packages/codegen/src/transpile/derive-conflicts.ts::chooseResolution`

```text
Applies the resolution policy to one report. The resolution is always the
offered AddConflict: a set upstream declared is recorded as upstream's
choice, anything else as the default. No AddConflict offered is `unusable`.
```

### `packages/codegen/src/transpile/derive-conflicts.ts::deriveConflictResolutions`

```text
The derivation loop: run `generate` with the current resolutions, and on each
reported conflict add the policy's resolution and run again, until `generate`
is clean. It stops unresolvable when a conflict is reported a second time
(the resolution did not resolve it), when no usable resolution is offered, or
when the resolutions already number the grammar's rules (the cap: each
resolution names at least one rule). When it converges, `pruneUnnecessary` runs on the converging run's report. A `generate` error throws — a grammar
that fails to build for any other reason is broken, not conflicted.
```

### `packages/codegen/src/transpile/derive-conflicts.ts::DerivationInput`

What the derivation loop is driven by: the rule-count cap, the upstream context, the sets the layer inherits from the layer below (which a clean run may withdraw; none for the first layer), and the `generate` callback that runs tree-sitter with a candidate draft.

### `packages/codegen/src/transpile/derive-conflicts.ts::reuseOrDeriveConflictResolutions`

```text
Skips the derivation of one section when nothing it depends on changed. When the saved
section carries the evaluated grammar's hash, they are tried in a single
`generate` (`generateSaved`, which runs them without writing them); a clean run is `reused`, unless it reports sets unnecessary, which `pruneUnnecessary` then drops or withdraws from the saved draft. Every clean run recomputes the withdrawals, so none outlives the grammar that made it unneeded. Any failure of that run, a conflict or a
build error such as a rule the set names that does not exist, is `stale`
with the failed outcome, not a cue to derive again: the hash covers every input of the derivation, so the
saved file was edited by hand or the hash misses an input, and either has to
be seen. A changed hash derives again from an empty list and no withdrawals, so no
stale entry survives.
```

### `packages/codegen/src/transpile/derive-conflicts.ts::pruneUnnecessary`

Runs after a clean run, from a reused or converged start. It drops every own resolution whose symbols the run called unnecessary (`sameConflictSet`) and withdraws every inherited set the run called unnecessary, regenerates, and repeats on the new run's report until a run reports nothing it can act on. Each pass can free another: a later, wider set can make an earlier, narrower one unnecessary, and a set only becomes unnecessary once the one it duplicated is gone. A start the first pass leaves alone is returned as it is, so a reuse with nothing to prune stays `reused`. Withdrawn sets keep the order the layer inherits them in. A set the grammar declares itself (upstream, neither in `resolutions` nor inherited) is never dropped, and is not regenerated for. If the run after a drop or a withdrawal reports a conflict, the set was needed after all: it stops `unresolvable` with `dropped-set-returned`, carrying the report and the resolutions without the dropped sets. Each regeneration counts in `iterations`. A synthetic grammar over one state pins it against the real CLI. The case where a later, wider set makes an earlier derived set unnecessary is pinned only by a fake generator: no grammar we have produces it, and none of the real-CLI cases reaches it.

### `packages/codegen/src/transpile/derive-conflicts.ts::Settled`

A derivation that ended with a section to keep or to write: `reused` or `converged`.

### `packages/codegen/src/transpile/evaluate-for-derivation.ts::DerivationInputs`

```text
What the conflict derivation needs from a grammar package: the base grammar's
inputs and the bound grammar's (`GrammarDerivationInputs`), one per section of
the resolutions file.
```

### `packages/codegen/src/transpile/evaluate-for-derivation.ts::GrammarDerivationInputs`

What one section's derivation needs from its evaluated grammar: its hash, its
rule count (the loop's cap), and the upstream context (declared conflicts and
reshaping edges).

### `packages/codegen/src/transpile/evaluate-for-derivation.ts::DERIVATION_INPUTS_MARKER`

```text
Precedes the child process's JSON on stdout, so anything the grammar printed
while evaluating cannot be mistaken for the result.
```

### `packages/codegen/src/transpile/evaluate-for-derivation.ts::grammarHash`

sha256 of the canonical JSON of what a conflict derivation reads, and nothing else:
- the parser input tree-sitter sees: `PARSER_INPUT`'s fields of the grammar as `prune-grammar-json.ts::treeSitterPruned` leaves it;
- the upstream context the policy maps upstream's declared conflicts through (`upstreamConflicts`, `sourceEdges`, `baseNames`);
- the tree-sitter CLI version.

`conflicts` stays out: while every resolution is an AddConflict, it is the only field the resolutions change. The grammar's name and every model-only fact it carries (options, patch sites, provenance, the layer record) stay out too, so an edit tree-sitter and the policy never read reuses the saved resolutions. A rule tree-sitter never receives, such as a placeholder mint nothing deposited into, stays out of the hash, as it stays out of grammar.json.

### `packages/codegen/src/transpile/evaluate-for-derivation.ts::derivationInputsOf`

The derivation inputs of an evaluated grammar. A grammar without derivation records was built by no layer pass, which the loop cannot derive for.

The edges are the records' `sourceEdges`, which each layer's pass computes over its own rules from the one upstream grammar. `baseNames` comes from the grammar's own `renamedFrom` and `splitFrom` stamps (`dsl/bind.ts::baseNamesOf`), so a renamed or split name chains through its base name to the upstream rule. A grammar with neither stamp has an empty `baseNames`. The hash takes the same upstream context, so a changed edge or base name derives again.

### `packages/codegen/src/transpile/evaluate-for-derivation.ts::requireFromHere`

```text
Resolves tsx from codegen's own dependencies, so the child process uses the
same loader whatever the caller's working directory.
```

### `packages/codegen/src/transpile/evaluate-for-derivation.ts::evaluateForDerivation`

Evaluates a grammar package's two layers in a fresh Node process (tsx loader, `evaluate-for-derivation.child.ts`): layer 1 for the base section and the top layer for the bound one (`grammars.ts::layerPath`), and returns the derivation inputs of both. A fresh process because Node caches an ES module, and the JSON it imports, for the life of the process: evaluating the grammar in the regen process would pin the `resolutions.json` it imported, and the compile that follows the loop would read those stale resolutions.

### `packages/codegen/src/transpile/evaluate-for-derivation.ts::PARSER_INPUT`

The grammar fields tree-sitter builds its parse tables from, which `grammarHash` hashes: `rules`, `extras`, `externals`, `inline`, `supertypes`, `word`, `precedences` and `reserved`. `conflicts` is not one of them, because the derivation writes it.

### `packages/codegen/src/transpile/evaluate-for-derivation.child.ts::module`

The child entry of `evaluateForDerivation`: evaluates the two layer files given as its arguments, layer 1 and then the top layer, and writes the marker and both derivation inputs as JSON to stdout. Layer 1's grammar hash, upstream conflicts and resolutions are the base grammar's, in base names. The top layer imports layer 1, so its evaluation reuses the module the first one loaded; a layer pass does not write the grammar it is given, so each layer evaluates as it would alone.

### `packages/codegen/src/transpile/conflict-resolutions-file.ts::conflictResolutionsPath`

```text
Where a package's derived resolutions live: `.smtree/resolutions.json`.
```

### `packages/codegen/src/transpile/conflict-resolutions-file.ts::writeConflictResolutions`

Writes the resolutions one per line (`printRecordLines`), each section sorted (`sortedSection`), leaving the file untouched when its content is already the same, so an unchanged derivation leaves the committed file untouched.

### `packages/codegen/src/transpile/conflict-resolutions-file.ts::ensureConflictResolutions`

```text
Seeds a package that has no resolutions yet with the empty set, so its
`grammar.smtree.ts` import resolves before anything has been derived.
```

### `packages/codegen/src/transpile/conflict-resolutions-file.ts::readConflictResolutions`

```text
The package's saved resolutions, seeding the empty set first when there are
none.
```

### `packages/codegen/src/transpile/conflict-resolutions-file.ts::rewriteConflictResolutions`

Rewrites the saved resolutions through `writeConflictResolutions`, so the committed file is in the writer's format even when the derivation reused it unchanged. The content does not change, and a file already in that format is left untouched. `generateWithDerivedConflicts` calls it once the conflicts settle.

### `packages/codegen/src/transpile/conflict-resolutions-file.ts::sortedSection`

A section with its resolutions sorted by their symbol sets, then by the whole record, and its `withdrawn` sets, when it has any, sorted by their symbols (`sortedBy`). Neither order carries meaning: each record names the policy step that chose it, tree-sitter reads the `conflicts` it receives as a set, and a layer drops a withdrawn set by membership (`dsl/layer.ts::layerConflicts`). A re-derivation that reaches the same sets therefore writes the same file, and one that changes a set diffs only in that record.

### `packages/codegen/src/transpile/conflict-resolutions-file.ts::sortedBy`

A sorted copy of `items`, in the ordinal order (`emitters/shared.ts::compareOrdinal`) of the JSON text of each item's `keyOf` value.

### `packages/codegen/src/transpile/conflict-driver.ts::stopRegen`

```text
Ends a regen on a blocking conflict record: writes it as the package's
`grammar-diagnostics.json`, the one place a grammar's blocking records are
read, and throws `GrammarDiagnosticError`.
```

### `packages/codegen/src/transpile/conflict-driver.ts::ConflictResolutionsStore`

```text
Where a package's resolutions are read from and written to. The grammar
imports `resolutions.json` directly, so a write is all a probe needs before
its `generate`.
```

### `packages/codegen/src/transpile/conflict-driver.ts::settleConflictResolutions`

```text
Reuses the saved resolutions or derives new ones against a store, one section
at a time. The reuse probe leaves the saved file untouched unless its clean run reports
sets unnecessary (then the prune rewrites the section, as a derivation does): it only generates,
so a stale section stays stamped and keeps failing on every run until someone
intervenes, rather than a rerun re-deriving and hiding an input the hash
misses. Every derivation probe writes its candidate list into its section with
`UNVERIFIED_GRAMMAR_HASH`, and only a `converged` list is stamped with its
grammar's hash, once, after its clean run. A derivation that fails or throws
therefore leaves an unverified section, and the next run derives it again
instead of reporting the partial list stale.
```

The base section is derived against the base grammar: each of its runs
generates with `GeneratedGrammar` `base`, so tree-sitter reports conflicts in
the base names the base sets are applied in. A base section whose hash matches
is generated on its own (`base`) only when the bound section must be derived,
so a base section that no longer generates is reported stale before a bound
derivation could absorb its missing sets; when both hashes match, the one
`bound` reuse probe checks both. The bound section follows, against the bound
grammar: each of its runs generates `bound`, which carries the renamed base
sets and the bound candidates, so it reports only the conflicts the bindings
add, in bound names. A split clone gets its sets here, never by copying its
origin's. Every finished run ends in a clean `bound` generate, which builds the
parser that ships and is what verifies the bound section, and a base section
it reused: the run is `settled`, or `failed` with the grammar whose section
did not settle. Only the bound hash changing (the bindings changed) keeps the
base section and derives the bound one from an empty list. The bound section
inherits the base section's sets, as `layerConflicts` gives them to the
second layer, so its clean run can withdraw the ones the bound grammar no
longer needs.

### `packages/codegen/src/transpile/conflict-driver.ts::SettledConflicts`

What settling a package's resolutions gives: `settled`, with each section's
result (`reused` or `converged`), or `failed`, with the grammar whose section
did not settle and its `stale` or `unresolvable` result. A bound section is
never derived after a base section fails.

### `packages/codegen/src/transpile/conflict-driver.ts::GeneratedGrammar`

Which grammar a `tree-sitter generate` run builds: `base`, layer 1, in a scratch entry (`scratch-entry.ts::withScratchEntry`), or `bound`, the top layer, in the package's `.smtree/`.

### `packages/codegen/src/transpile/conflict-driver.ts::generateWithDerivedConflicts`

The conflict loop for one grammar package: read the saved resolutions (seeding them if missing), evaluate both layers once in a fresh process for each section's hash, rule count and upstream context (`evaluate-for-derivation.ts::evaluateForDerivation`), then settle the resolutions (`settleConflictResolutions`). Each probe writes its candidate set and runs `tree-sitter generate --json-summary`, a base probe in a scratch entry and a bound one in the package's `.smtree/`; the last, clean bound run leaves the generate outputs in place. Saved resolutions that turn out stale, or a derivation that cannot converge, become the blocking `conflict-resolutions-stale` or `conflict-unresolvable` record (`compiler/diagnostics/conflicts.ts`): the driver writes it as the package's `grammar-diagnostics.json` and throws `GrammarDiagnosticError`, which stops the regen. A settled run logs both sections' counts. A clean run's JSON summary goes to stdout and anything the grammar wrote to stderr before it stays on stderr (`splitGenerateStderr`), so a quiet regen shows only the latter.

### `packages/codegen/src/transpile/conflict-driver.ts::generateInPlace`

Runs `tree-sitter generate --json-summary` in a package's `.smtree/`. tree-sitter writes `grammar.json` before it builds the tables, so a generate that stops on a conflict leaves a new `grammar.json` beside the old `parser.c`. The old one is put back then, or the new one removed where there was none: A generate that is killed can't put it back; the record of the last one that finished tells the two apart then (`compile-parser.ts::recordGeneratedParser`).

### `packages/codegen/src/transpile/tree-sitter-cli.ts::runTreeSitterCliCapturing`

Runs the tree-sitter CLI like `runTreeSitterCli`, with stdout passed through and stderr captured, and returns the exit status with stderr: the `--json-summary` report is written to stderr.

### `packages/codegen/src/transpile/compile-parser.ts::buildParserWasm`

Builds `.smtree/parser.wasm` from the sources the last `tree-sitter generate` left in `.smtree/src/`, after putting the external scanner in place (`syncExternalScanner`). It never runs `generate` itself: a regen calls it right after its own generate, so every regen rebuilds the wasm. It compiles only a `parser.c` that was generated from the `grammar.json` beside it (`recordGeneratedParser`) and stops with `stale-parser` otherwise, since it would record an older grammar's parser as current. The sources are hashed before that check and before the build, so a source that changes meanwhile leaves a parser that reads as stale, never one that reads as current.

### `packages/codegen/src/transpile/compile-parser.ts::ensureParserWasm`

Returns the path to `.smtree/parser.wasm`, building it only when `builtParserWasm` reports it not fresh: missing, its sources changed since it was recorded, or its bytes differ from the recorded digest. `built` says whether it built. A fresh wasm is returned as it is.

### `packages/codegen/src/transpile/compile-parser.ts::UPSTREAM_RECORD`

`.smtree/upstream.json`, the committed `UpstreamRecord`.

### `packages/codegen/src/transpile/compile-parser.ts::UpstreamRecord`

What a generation built the committed `upstream.wasm` and parser with: the upstream key (`upstreamKeyOf`), the toolchain list hashed into it (`treeSitterToolchain`), written side by side from the same list so the two never disagree, and `wasm`, the digest of the bytes it built, which `builtUpstreamWasm` checks the file against. The list is the committed tree's record of its toolchain, which verification compares when no local generation vouches for the tree (`toolchainMove`).

### `packages/codegen/src/transpile/compile-parser.ts::readUpstreamRecord`

The `UpstreamRecord` in a `.smtree` directory, or `undefined` where none is or the file is no JSON. A record with a merge conflict in it counts as none, for `parser.json` too, so a full regen writes it anew. Its fields are optional, since a record written before the toolchain list was added has only the key.

### `packages/codegen/src/transpile/compile-parser.ts::writeUpstreamRecord`

Writes an `UpstreamRecord` into a `.smtree` directory, tab-indented with a trailing newline.

### `packages/codegen/src/transpile/compile-parser.ts::withUpstreamGrammar`

Stages the unmodified upstream grammar in a fresh temporary directory: a `grammar.js` that re-exports the package's `base.ts` (the grammar semmetree builds on, with whatever its dependencies resolve to, overrides included) and, for a grammar listed in `UPSTREAM_GENERATION_CONFLICTS`, extends it with the conflicts the upstream package needs to generate at all (typescript's `using` syntax under the pinned javascript declares none), the grammar's `.smtree` `package.json` and `tree-sitter.json`, and the upstream scanner with every file it includes. The directory sits two levels deep so a scanner's relative includes (typescript's `../../common/scanner.h`) stay inside it, and it is removed afterwards. The callback receives the staged scanner files, which are the key's scanner input.

### `packages/codegen/src/transpile/compile-parser.ts::upstreamKeyOf`

The staged grammar's key: what builds the parser (the given `treeSitterToolchain` list, by default the current one), the `grammar.json` that `generate --no-parser` writes, and each staged scanner file by its path in the staging directory and its contents, in sorted order. A scanner that delegates to a header (typescript's) is keyed on the header too. Equal keys mean the same parser, so the key decides whether the judge is rebuilt without generating a parser.

### `packages/codegen/src/transpile/compile-parser.ts::buildUpstreamWasm`

Generates and builds the staged upstream grammar to the given wasm path with the same CLI that builds semmetree's own parser. For a grammar on its published version the result parses as the published wasm does; for a pinned grammar (a git tag, an overridden dependency) it is the only wasm that matches what semmetree builds on.

### `packages/codegen/src/transpile/compile-parser.ts::ensureUpstreamWasm`

Writes `.smtree/upstream.wasm`, the upstream judge, when its key differs from the recorded one or the file is not the one its record names (`builtUpstreamWasm`: missing, unrecorded, or other bytes), after installing a missing wasm toolchain (`ensureWasmToolchain`). It then writes the `UpstreamRecord` whether or not it rebuilt, with the digest of the bytes it built or kept, so the committed toolchain list is current even when the key was. The regen runs it beside `buildParserWasm`, before the compile reads the file (`compiler/compile.ts::compileGrammar`), so the judge follows every change to the upstream grammar and costs only the key and one digest when nothing changed.

### `packages/codegen/src/transpile/compile-parser.ts::BuiltWasm`

A committed wasm checked against the record beside it: when `fresh`, its bytes and the record, whose `wasm` digest those bytes have; otherwise the reason it can't be read (it does not exist, no record names what it was built from, the record says it was built from other inputs, or its bytes are not the ones the record names). `ParserWasm` (`builtParserWasm`) and `builtUpstreamWasm` both return it, from one check.

### `packages/codegen/src/transpile/compile-parser.ts::ParserWasm`

The grammar's own `.smtree/parser.wasm` checked against `parser.json` (`BuiltWasm` of a `ParserRecord`).

### `packages/codegen/src/transpile/compile-parser.ts::builtParserWasm`

The grammar's own `.smtree/parser.wasm`, fresh when `parser.json` records the parser sources it reads now (`parserSourceKey`) and the digest of its bytes. A stale one carries the reason, which `compiler/generated-metadata.ts` reports as `stale-parser` and `ensureParserWasm` answers by rebuilding.

### `packages/codegen/src/transpile/compile-parser.ts::recordGeneratedParser`

Writes into `parser.json` which `grammar.json` and `parser.c` belong together, as one digest of both. Whoever runs a full `tree-sitter generate` in a `.smtree/` calls it once that has succeeded and `grammar.json` is pruned. tree-sitter writes `grammar.json` before it builds the tables, and `generate --no-parser` writes nothing else, so a killed generate or a hand-run one leaves files that don't match the record. What the last build recorded of its sources and its wasm stays, except where the file is no JSON, as after a merge conflict: a full generate writes it anew. The file is left alone when it already says so.

### `packages/codegen/src/transpile/compile-parser.ts::generatedFromCurrentGrammar`

Whether the committed parser comes from the grammar as it is now. `parser.c` has to be the one generated from the `grammar.json` beside it (`recordGeneratedParser`), because the rest compares `grammar.json` alone. `transpileOverrides` writes into a scratch folder, and each file it writes (the entry, which names the top layer, the two configurations and the scanner) has to equal the committed one byte for byte. Then `tree-sitter generate --no-parser` writes the grammar's `grammar.json` there, and after the same pruning it has to equal the committed one too. A capture that renames a field changes it, as any edit of `grammar.smtree.ts` or of a rule function does. `gen --all` asks this wherever it leaves the parser as it is, with `--skip-ts-chain` or after `--transpile` alone, and stops with `stale-parser`: a native reader generated for one field beside a parser that writes another reads the slot as missing, and no type check sees it.

### `packages/codegen/src/transpile/compile-parser.ts::builtUpstreamWasm`

The grammar's `.smtree/upstream.wasm`, fresh when its bytes are the ones `upstream.json` records (`UpstreamRecord.wasm`). It does not compare the record's key with upstream's current inputs: computing the key runs tree-sitter, which is `ensureUpstreamWasm`'s work in the regen. Its readers are `ensureUpstreamWasm`, which rebuilds a stale file, and the loader (`compiler/generated-metadata.ts::upstreamLanguageOf`), which refuses one.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::RuntimeFloors`

One text for each runtime semmetree runs on, Node and Bun.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::RUNTIME_FLOORS`

The oldest Node and the oldest Bun semmetree supports, read from `engines` in codegen's `package.json`. CI runs the suite on the newest release of Node's floor and on the Bun floor itself.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::versionParts`

Numeric parts of a runtime's version or an `engines` floor, with a leading `v` or `>=` dropped.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::meetsFloor`

Whether a version is at or above a floor, compared part by part as numbers.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::grammarRuntimeViolation`

Why tree-sitter can't evaluate the grammar with a runtime at a version, or `undefined` when it can or semmetree does not know the runtime. The runtime is a name on `PATH` or a path, as `TREE_SITTER_JS_RUNTIME` gives it. A version below the floor is refused, and so is any path to Bun, which tree-sitter would call as it calls no other runtime by path and fail with Bun's own help text. Takes the version as a string, so the refusal is tested without spawning an old runtime.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::runsGrammarWith`

How a message names the runtime that evaluates the grammar: the one on `PATH` for a bare name, otherwise its path.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::runtimeVersion`

What a runtime answers to `--version`. One that does not start is reported with what it was wanted for and the variable that names another, since the process may itself run on a Bun or Node that is not on `PATH`.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::assertBunFloor`

Refuses a process that runs on a Bun below the floor, and asks nothing of one on Node. The CLI calls it before every command and the compiler before it builds, because an older Bun does not fail by itself: it ignores a build option it does not know and reports success.

### `packages/codegen/src/transpile/tree-sitter-cli.ts::assertGrammarRuntime`

Throws `grammarRuntimeViolation`'s message for the `node` or `bun` on `PATH`, whichever tree-sitter spawns to load `grammar.js` (`grammarRuntime`), or for the one a path names. `native` is tree-sitter's own engine and is no executable to ask. The `bun` on `PATH` can be older than the one running this process, so it is asked for its own version. Checked before a regen generates, because an older Node would otherwise fail inside the grammar with a syntax error.

### `packages/codegen/src/transpile/source-parser.ts::buildSourceParser`

Builds the parser of the completed authored layer, layer 1, for source-query validation. It generates in a scratch entry (`scratch-entry.ts::withScratchEntry`) whose `grammar.js` re-exports layer 1, reusing the package's settled base conflicts and its existing scanner and includes. The canonical WASM compiler builds that parser; its bytes are returned, and the scratch directory is removed on success or failure. The package's own `.smtree/` parser artifacts are never rewritten.

### `packages/codegen/src/transpile/scratch-entry.ts::withScratchEntry`

Runs `run` in a scratch parser directory, `<tmp>/<grammar>/.smtree/`, whose `grammar.js` re-exports one of the package's layers by absolute file URL, beside a copy of the package's `tree-sitter.json`; the directory is removed after, whether `run` returns or throws. A `tree-sitter generate` there builds the chosen layer without touching the package's `.smtree/`, which holds the top layer's outputs. The layer's own relative imports, `resolutions.json` among them, resolve from the layer's file, so they are the package's.
