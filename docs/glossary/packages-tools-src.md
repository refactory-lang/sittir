# `packages/tools/src` — Function Glossary

### `packages/tools/src/languages.ts::languageByName`

The language descriptor a grammar package exports as its default, loaded by the grammar's name (`rust`, `typescript`, `python`, `scm`, `regex`). Tools that take a grammar name use it to reach the public surface: `createEngine(await languageByName(name))`, or the descriptor's `load()` for the native engine. It throws, naming the package, when the package has no default descriptor.

It has two overloads. A grammar's name (`G extends keyof LanguageApis`) returns that grammar's `Language<LanguageApis[G]>`, so the engine it builds type-checks the grammar's nodes and render options. Because this is a plain indexed access rather than a conditional type, it also resolves for a `G` that is still generic, so a helper generic over the grammar can forward it. Any other `string` returns the base `Language<LanguageAPI>`.

A union of names matches the first overload and yields `Language` of a union of APIs. `createEngine` resolves its overloads against the first member of such a union and refuses the rest. A caller that loops over several grammars therefore widens the name to `string` first, and gets the base API.

### `packages/tools/src/languages.ts::LanguageApis`

Each grammar package's exported API type, keyed by the grammar's name. It is the one type-level list of grammars in tools; `languages.test.ts` pins its keys to the grammars found on disk (`allGrammars()`), and `bootstrap-grammar` adds the row for a new grammar.

### `packages/tools/src/grammar-internals.ts::GrammarModules`

The generated artifacts tools need beyond the public language descriptor and engine, keyed by their generated filenames. Selecting a filename determines the module's export types. Raw factory maps include functions, constants and objects; named raw exports remain `unknown` until narrowed by their caller. Runtime factories retain their existing calling conventions. Public builders and parse/read operations use `languageByName`, `language.load()` and `createEngine`.

### `packages/tools/src/grammar-internals.ts::grammarModulePath`

The absolute path of a generated source artifact under a discovered grammar package, or `undefined` for an unknown grammar or missing file. Accepted filenames come from the internal module contract plus `node-model.json5` and the builder bundle source. The node model remains pure data and is read separately. Type-checking tools can inspect the source at this same path without importing it.

### `packages/tools/src/grammar-internals.ts::importGrammarModule`

Imports a generated module through its `pathToFileURL` URL, which ESM accepts across platforms. The result has the export type selected by the filename. A missing file returns `undefined`, preserving callers' optional-artifact behavior. A file that exists must carry every export `GrammarModules` declares for it: one that reads `undefined` throws an error naming the grammar, file and export, so a partly generated module can never pass for an empty map. Import errors propagate to the caller's failure reporting.

### `packages/tools/src/grammar-internals.ts::requireGrammarModule`

The required-artifact form of `importGrammarModule`. Missing artifacts throw an error naming the grammar and generated filename, so validators record a load failure instead of treating an empty map as a successful run. It shares path resolution and importing with the optional loader.

### `packages/tools/src/codegen-surface.ts::evaluateGrammar`

Evaluates a grammar package by name through codegen's `evaluatePackage`, so every probe and diagnostic tool builds its model with the package's real file types and entry choice; `base` selects the upstream `grammar.js` where a tool offers to show it before overrides. `buildSimplifiedGrammar`, the refs, stages and grammar-diagnostics tools start here, and none resolves an entry path or passes file types itself. Full node-map loaders use the canonical compiler instead of rebuilding its phases.

### `packages/tools/src/codegen-surface.ts::buildNodeMap`

Compatibility entry point for `compileNodeMap`. Tools that need an assembled node map receive the canonical compiled model, including hydrated references and registered option defaults. The former independent evaluate/link/normalize/assemble path omitted both facts.

### `packages/tools/src/codegen-surface.ts::compileNodeMap`

The node map of `compileGrammarOf`. With `unbound`, it compiles layer 1, `grammar.smtree.ts`, with the id tables that evaluation predicts: the base grammar's model, which the grammar bindings are derived against. Canonical grammar diagnosis resolves declared preferences through the existing site resolver, and compilation hydrates slot references. Both tool loader names share this path; phase-specific tools retain `evaluateGrammar` and `buildSimplifiedGrammar`.

### `packages/tools/src/sync-base.ts::syncBase`

Merges the base ref into the current branch and resolves the one conflict class that is mechanical: generated files. It refuses a dirty tree, fetches when the ref names a remote, then merges without committing. A conflict outside every grammar's generated roots (`generatedRootsFor`) stops the run and is listed, with the merge left in progress for a human. When every conflict is generated, the base's side is taken. Then every grammar is verified (`verifyManifestForGrammar`), clean merges included (a merge can leave a grammar's generated files stale without conflicting), and exactly the grammars whose files conflicted or fail verification are regenerated, forced, in one call, so the workspace is checked once after all of them; the merge is committed if regeneration stays inside the generated roots; if regeneration changes any file outside the generated roots the diff is printed and nothing is committed, because that is a real interaction between the two branches. `validation-history.jsonl` merges by union and never conflicts. The core takes the roots, a verify callback and the regenerate callback as a `SyncBaseTarget`, so it is tested against a scratch repository.

### `packages/tools/src/sync-base.ts::repoSyncTarget`

The repository's `SyncBaseTarget`: every registered grammar's generated roots (stable or not: regex and scm are verified too) and a `verify` that is `verifyManifestForGrammar(...).ok` and a `regenerate` that is `regenerateGrammars` with `force`, the loop `pnpm run regen:all` runs: sync-base has already decided which grammars need it.

### `packages/tools/src/regen.ts::regenerateGrammars`

Installs a missing wasm toolchain first (`ensureWasmToolchain`), so every fingerprint it and the generations take names the toolchain that builds the parsers. Then writes the vocabulary path list (`writeVocabularyPaths`), once per run and whether or not any grammar is stale, since no grammar owns it. Regenerates the stale ones of `grammars` (all of them under `force`), each step in a fresh `gen` process, in two passes. The first generates every stale grammar at once (`gen --all --no-build-native --no-workspace-check`, at most `availableParallelism()` at a time, through `runPrefixed`), with no native build, because cargo resolves every workspace crate and a grammar not yet regenerated would not compile against the new emitters. The second builds each native binding in turn from the sources the first wrote (`gen --native-only`, which generates nothing, through `buildNative`), and only the last runs the workspace check (`runWorkspaceCheck`). When no grammar is regenerated, it runs the workspace check itself, once, after any re-extraction, so a run in which everything is fresh still proves the workspace compiles. The bindings build one at a time: they share a cargo target, and semmetree-core must recompile under each grammar's napi typedef folder for its types to reach that grammar's `index.d.ts`. Before any work it clears the completion record (`clearRegenRecord`) of every grammar it regenerates, and it writes each one's record (`writeRegenRecord`) only after every native build and the workspace check have succeeded; a run that fails anywhere leaves those grammars to regenerate on the next run, however fresh their files look. A grammar whose generation and native binary are current but whose fixtures are not (`staleness`) instead has only its parity fixtures re-extracted (`gen --all --post-generate-only`, at most `availableParallelism()` at a time, output prefixed), after the native builds; its record is written once that succeeds. A run that succeeds ends with one line per grammar: its outcome from `pendingWork` (or `regenerated: forced`) and its diagnostic counts by severity (`severitySummary` over `readGrammarDiagnostics`). Each record carries the source hash and fixture sources taken before any work starts (`runInputs`), beside the binary and fixture files hashed after (`recordAfter`). Returns the exit status of the first generation that failed, in grammar order, before any native build starts; otherwise that of a failed native build (1 when it has none), then that of the first failed re-extraction, then that of its own workspace check; 0 when every one succeeds: `regen:all` exits with it, and `repoSyncTarget` throws on it. `pnpm run regen:all` runs it over the stable grammars, and `repoSyncTarget` over the grammars a merge affected.

### `packages/tools/src/regen.ts::pendingWork`

What each grammar needs (`staleness`), with its outcome for the closing status line: `skipped` with why it is fresh, `re-extracted fixtures` or `regenerated` with why not. Under `verbose` it also prints each as the run starts (`skipped`, `re-extracting fixtures`, `regenerating`). A skip never stands in for a gate: anything that gates a pull request regenerates with `force`.

### `packages/tools/src/regen.ts::Work`

The grammars a run regenerates in full and those whose fixtures alone it re-extracts, and every grammar's outcome, in grammar order, for the closing status lines.

### `packages/tools/src/regen.ts::Staleness`

What a grammar needs, a full regeneration or a re-extraction of its fixtures, and why.

### `packages/tools/src/regen.ts::regenerate`

A `Staleness` that asks for a full regeneration, for the given reason.

### `packages/tools/src/regen.ts::generationStaleness`

Why a grammar's generated files or native binary are not current, or undefined when both are: its generated files must verify against its sources (`verifyManifestForGrammar`: sources, upstream, generated files and the binary's freshness), and its native binary must have been built from the current native inputs under the `gate` profile, toolchain and build configuration (`nativeBuildFreshness`), the build regeneration would run.

### `packages/tools/src/regen.ts::staleness`

What a grammar needs, or undefined when it is current. A full regeneration when its generated files or native binary are not current (`generationStaleness`), or when its last regeneration did not finish: the completion record (`readRegenRecord`) must name the current source hash and the binary now present (`currentRecord`). Generation records the manifest, and the native build its stamp, before the workspace check and the post-generate steps run, so files and binary can both look fresh after a run that failed; only the record says the run finished. When all of that holds but a file parity fixture extraction reads or writes has changed since the record was written (`fixtureInputs`: the corpus, the extractor's code, the lockfile or the fixture files themselves), only the fixtures are re-extracted, with the first changed file as the reason. A record written before it carried fixtures counts as changed.

### `packages/tools/src/regen.ts::RegenerateOptions`

`force` regenerates every grammar, fresh or not: `regen:all --force` or `SMTREE_REGEN_FORCE=1`. `verbose` streams every child's output as it prints it, as `regen:all --verbose` or `SMTREE_REGEN_VERBOSE=1`; without it the run is quiet (`runPrefixed`, `buildNative`).

### `packages/tools/src/regen.ts::runPrefixed`

Runs `gen` for one grammar with the given flags (the first pass, or a fixture re-extraction), each line prefixed with the grammar. Stderr always passes through. Stdout streams under `verbose`; otherwise it is kept and printed in full only when the child fails, so a quiet run never hides the cause. Resolves with the exit status once the process and both its streams have closed.

### `packages/tools/src/regen.ts::prefixed`

Hands a stream to `output` line by line, each line prefixed with the grammar, so concurrent generations stay readable.

### `packages/tools/src/regen.ts::currentRecord`

The completion record a regeneration finishing now would leave (`recordAfter` of `runInputs` taken now), which `staleness` compares with the one on record.

### `packages/tools/src/regen.ts::RunInputs`

What a regeneration of one grammar reads, taken before the work starts: its source hash and its fixture sources.

### `packages/tools/src/regen.ts::runInputs`

The grammar's `RunInputs` as they are now: `computeSourceHash` and `fixtureSources`.

### `packages/tools/src/regen.ts::recordAfter`

The completion record of a run that started from `before`: its source hash and fixture sources, the SHA-256 of the host binary from that binary's build stamp, and the fixture files as they are now (`fixtureOutputs`). Undefined when the binary was never stamped.

### `packages/tools/src/regen-record.ts::RegenRecord`

What a finished regeneration of one grammar produced: the source hash it generated from, the SHA-256 of the native binary it built, and the content hash of each file its parity fixture extraction read or wrote (`fixtureInputs`).

### `packages/tools/src/regen-record.ts::readRegenRecord`

The grammar's completion record, from `node_modules/.cache/semmetree/regen/<grammar>.json` under `cwd`, or undefined when there is none.

### `packages/tools/src/regen-record.ts::writeRegenRecord`

Writes the grammar's completion record with `writeFileAtomic`, loaded through the codegen surface.

### `packages/tools/src/regen-record.ts::clearRegenRecord`

Removes the grammar's completion record, if any.

### `packages/tools/src/fixture-inputs.ts::fixtureInputs`

Every file parity fixture extraction reads or writes for one grammar under `root`, with the SHA-256 of its content, by repo-relative path: `fixtureSources` and `fixtureOutputs`.

### `packages/tools/src/fixture-inputs.ts::fixtureSources`

What parity fixture extraction reads for one grammar under `root`, hashed (`contentHashes`): the grammar's corpus (`corpusFiles`); every module extraction runs, the import closure (`moduleClosure`) of `post-generate.ts` and of each codegen module the tools load through the codegen surface (`codegenModuleFiles`), since those are loaded by a computed specifier the closure cannot follow; and the lockfile, for the extractor's installed dependencies.

### `packages/tools/src/fixture-inputs.ts::fixtureOutputs`

The fixture files extraction writes for one grammar under `root`, hashed (`contentHashes`), so a hand edit or deletion of one counts too.

### `packages/tools/src/fixture-inputs.ts::corpusFiles`

The repo-relative paths of every file in the grammar's corpus directory under `root`, its upstream entries and its local file alike.

### `packages/tools/src/fixture-inputs.ts::EXTRACTOR`

The repo-relative path of `post-generate.ts`, where parity fixture extraction starts.

### `packages/tools/src/fixture-inputs.ts::LOCKFILE`

`pnpm-lock.yaml`.

### `packages/tools/src/codegen-surface.ts::codegenModuleFiles`

The absolute path of every codegen module the surface can load (`MODULES`), so what the tools run through `load` and `invoke` can be hashed like their static imports.

### `packages/tools/src/codegen-surface.ts::compileGrammarOf`

`compileGrammar` for a grammar by name, with the id tables its evaluation reads. With `unbound`, it compiles the grammar without its grammar bindings, against the tables that grammar predicts: the base grammar's model, which the grammar bindings are derived against.

### `packages/tools/src/codegen-surface.ts::Compilation`

What `compileGrammar` returns, as the tools see it through the codegen surface.

### `packages/tools/src/regen.ts::inPool`

Runs `run` over `items` with at most `limit` running at once, keeping the results in item order.

### `packages/tools/src/regen.ts::buildNative`

Builds one native binding (`gen --native-only`). Under `verbose` the child inherits the console. Otherwise cargo runs with `CARGO_TERM_QUIET`, stderr passes through, and stdout is kept and printed, prefixed with the grammar, only when the build fails. Returns the exit status, 1 when there is none.

### `packages/tools/src/regen.ts::SKIPPED`

The reason a fresh grammar is skipped: its generated files, native binary and fixtures are all current. Shared by the up-front verbose line and the closing status line.

### `packages/tools/src/regen.ts::toStdout`

Writes one already-terminated line to stdout; the sink for streamed and kept child output.

### `packages/tools/src/scripts/check-baseline-regression.ts::baseValidators`

The validators a baseline records. The head is checked for every validator; a base may predate some, as it may predate a grammar new to head. The base's schema check and the format-deferred rule walk only these; the other rules walk every row the head records (`ComparedRow`).

### `packages/tools/src/scripts/check-baseline-regression.ts::checkFailRise`

Rule 3: the first row whose fail count (`total - metric`) rose without a declaration that covers it (`declarationMismatch`). A declaration names the row under its grammar by validator, or as `parityFixtures`. It walks every grammar the head records, so a row the base does not record (a validator or grammar the change adds) rises from `UNRECORDED_ROW`'s zero counts and is declared `from` `{ pass: 0, total: 0 }`. It runs after `checkCounts`, so a pass that fell beside the rise has already failed there. `totals.fail` is the sum of the rows, so no rise in it can pass this rule unless every row's rise is declared.

### `packages/tools/src/scripts/check-baseline-regression.ts::declarationMismatch`

Why a `baselineCounterChange` entry does not cover a row: there is none, its `from` is not the base's counters, or its `to` is not the head's. Undefined when it covers the row. The declared total drop (`declaredCounterChangeHolds`) the declared fail rise (`checkFailRise`) and the declared case loss (`caseLossMismatch`, which also reads its `cases`) all read a declaration this way.

### `packages/tools/src/scripts/check-baseline-regression.ts::validateCasesByKind`

The shape of a row's optional `casesByKind`: a plain object with sorted keys, each count a positive integer (a kind with no cases is left out), summing to the row's `total`. Every case is counted under its kind, so the inventory cannot drift from the count it explains.

### `packages/tools/src/scripts/check-baseline-regression.ts::ComparedRow`

One row the head records, with the metrics it is compared on: a validator's `pass`, a roundtrip validator's `astMatchPass` as well, or the parity fixtures' `pass`, each with its base and head values (`ComparedMetric`). A row the base does not record is compared against `UNRECORDED_ROW`. `comparedRows` yields a grammar's rows in one order, so the count rule, the total-drop rule, the fail-rise rule and the failure-list rule walk the same rows.

### `packages/tools/src/scripts/check-baseline-regression.ts::caseLosses`

The cases a row lost, kind by kind: each kind whose cases in the head's `casesByKind` fall short of the base's, split into kinds that departed (in the base's `kinds` and missing from the head's, `kindsMissingFrom`) and kinds that did not, which are the kinds still in `kinds` and the keys that are not one of the base's kinds. With no `kinds` on either side, no kind departs, so every loss is compared. A gain is never netted against a loss. Undefined only when the base records no cases by kind for the row, as a baseline collected before the field existed does; `checkHeadKeepsInventories` has already rejected a head that drops them.

### `packages/tools/src/scripts/check-baseline-regression.ts::unexplainedDrop`

Why a row's pass drop is a regression, or undefined when it is not: its fail count (`total - metric`) rose, the row has no case losses to read (`caseLosses` undefined), or a kind that did not depart lost cases. A drop whose every lost case belongs to a departed kind is explained.

### `packages/tools/src/scripts/check-baseline-regression.ts::checkCounts`

Rule 1, per row of `comparedRows`. A pass drop that `unexplainedDrop` does not excuse is a `pass-count-drop`. Then, whether or not the pass fell, a loss of cases by a kind that did not depart is a `case-loss` unless the row's declaration covers it (`caseLossMismatch`). A row where departed kinds lost cases is added to `explained` with those kinds and their cases, which the passing verdict carries and the CLI prints, so the departures a change relies on are visible in CI output.

### `packages/tools/src/scripts/check-baseline-regression.ts::caseLossMismatch`

Why a row's declaration does not cover its case losses: its counters do not match (`declarationMismatch`), or its `cases` does not name every kind that did not depart and lost cases, each with the base's and the head's count. Binding a declaration to the counts of the kinds that moved keeps it to the one comparison it was written for: once the change merges, the base holds the declared `to` counts, so a later move of cases in the same row, even one that leaves the row's pass and total where they were, is not covered.

### `packages/tools/src/scripts/check-baseline-regression.ts::checkHeadKeepsInventories`

Rejects a head that records less than its base: `kinds` the base records, or the `casesByKind` of a row the base records them for. A collected head always records both, so an omission is an edited or truncated record, and without the rejection it would switch the per-kind comparison off. A base without them, collected before the fields existed, still loads.

### `packages/tools/src/scripts/check-baseline-regression.ts::checkTotalDrop`

Rule 2: the first row whose base records no cases by kind (`roundtrip`, or any row of a base collected before inventories) and whose total fell while its pass held, without a declaration naming it with `from` equal to the base's counters and `to` equal to the head's (`declarationMismatch`). Failing cases left such a row, and nothing else tells where they went. A row that lost a pass is left to `checkCounts`, which no declaration excuses, so the two rules never name the same row. A row whose base records cases by kind is held case by case by `checkCounts`, so a departed kind takes its cases, failing ones included, with no declaration. It walks the rows `comparedRows` yields, so a declaration that names one row excuses no drop in another.

### `packages/tools/src/scripts/check-baseline-regression.ts::UNRECORDED_ROW`

The counts a row the base does not record is compared against: no cases, no passes and no AST matches. Such a row cannot drop or lose a case, and every failure it brings is a fail rise.

### `packages/tools/src/scripts/check-baseline-regression.ts::listRiseUnexplained`

Whether a row's failing and format-deferred list (a validator's `failingKinds` and `formatDeferredKinds`, or the parity fixtures' `failingByKind` and `formatDeferredByKind` ids) grew by more than the row's total did, or grew while its pass fell. Growth within the total's is new cases that fail, and `checkFailRise` already holds their count to a declaration. A row whose fail rise is declared is not held to it at all (`failRiseDeclared`). An item that moves from the failing list to the format-deferred one keeps the sum.

### `packages/tools/src/scripts/check-baseline-regression.ts::ROUNDTRIP_BY_VALIDATOR`

Every validator `GrammarEntry` declares, mapped to whether its result is a `RoundtripResult` and so carries `astMatchPass`. The type requires every validator and the right flag for each, so a validator added to `GrammarEntry` fails type-check here until the checker compares it. `VALIDATORS` is its keys, and the shape check rejects a record holding any other validator, whose cases no rule would compare.

### `packages/tools/src/scripts/check-baseline-regression.ts::ownEntry`

A record's own entry under a key the data supplies (a kind, a grammar), or `undefined` when the record has none. A record parsed from JSON is a plain object, so a plain lookup of a kind named `constructor` or `toString` that the record lacks reads the inherited `Object` member, not `undefined`: a lost case's count becomes `NaN` and the loss vanishes, and a missing grammar reads as present. Every lookup by such a key goes through this.

### `packages/tools/src/scripts/check-baseline-regression.ts::declaredRow`

The head's declaration for one grammar's row (a validator, or `parityFixtures`), looked up by own entries (`ownEntry`). The total-drop, case-loss and fail-rise rules all read a row's declaration through it.

### `packages/tools/src/scripts/check-baseline-regression.ts::kindsMissingFrom`

The kinds one grammar entry records in `kinds` that the other does not: with the base first, the kinds that departed; with the head first, the kinds that arrived. Empty when either side records no `kinds`, so a baseline collected before the field existed departs and adds nothing.

### `packages/tools/src/scripts/check-baseline-regression.ts::validatorSum`

The size of a validator's failing and format-deferred lists (`failingKinds` and `formatDeferredKinds`), leaving out the entries whose kind (`kindOfLabel`, since the built-render-parse row labels each with its surface) is in `uncounted`. `checkFormatDeferredRise` leaves out the head's arrived kinds (`kindsMissingFrom`): a kind that splits or is renamed lists its failing parts under new names, which is no spread of failures among kinds that exist on both sides, and `checkFailRise` holds their count. A departed kind is still counted in the base's list, so a failing kind merged into one that survives keeps the sum.

### `packages/tools/src/scripts/check-baseline-regression.ts::isKindId`

Whether a key is a kind id: a non-negative integer, written the way `String(id)` writes it. The parity fixtures key `failingByKind` and `formatDeferredByKind` by the node's numeric `$type`, and an object enumerates such keys in ascending numeric order, the collector's order, so the shape check needs no order check for them: ids 98 and 127 enumerate as 98, 127, which a string comparison would refuse.

### `packages/tools/src/scripts/check-baseline-regression.ts::failureListSizes`

A row's failing and format-deferred list sizes on the base and the head, for the failure-list rule: the parity fixtures' failure ids (`parityFixturesSum`), or a validator's failing kinds (`validatorSum`, the head's without the kinds it adds). Undefined for a validator the base does not record, which the rule does not compare.

### `packages/tools/src/scripts/check-baseline-regression.ts::failRiseDeclared`

Whether a row's fail count (`total - pass`, or `total - astMatchPass` for a roundtrip validator) rose and a declaration covers the row (`declarationMismatch`), the rise `checkFailRise` accepts. The failure-list rule does not hold such a row to its allowance: one new failing case can list several kinds, a corpus entry every kind it fails in. A declaration whose row did not fail more excuses no list growth, and an inherited one cannot match, as its `from` no longer equals the base.

### `packages/tools/src/scripts/required-slot-census.ts::admittingSlots`

The census behind the typing rule, run over the compiled grammar's node map (references hydrated and preferences registered, as the emitters see it): every config slot that is required and that `slotFilledWhenOmitted` does not accept must be a required key whose type has no `undefined` member, in the strict config, in the builder's direct-value parameter and (with `includeLoose`) in the loose config. A builder whose whole config is optional is held to the same rule. The one exemption class is the literal affix slots of a token-interior kind (everything in a lexed-interior kind that is not its content slot): the coercer fills them from the spelled form, which the model does not declare. The loose check type-checks a probe module per grammar with tsrs (`probeDiagnostics`), and counts each `TS2322` in it as a loose slot. The census takes about 12 s for all five, and it runs as `pnpm run type-check:required-slots` (a CI step beside the type-check), and the unit test `strict-required-slot-types.test.ts` runs the strict half only.

### `packages/tools/tests/argument-optional-honesty.test.ts`

Every kind `argumentOptional` says can be built with no argument is built with none, rendered through the engine, and re-parsed: the render must round-trip. The model's claim that a slot is filled when omitted is thereby tested against the real factory, not only derived.

### `packages/tools/src/native-pack.ts::WorkspaceManifest`

The fields of a workspace package's manifest that decide whether it can be installed
from the registry.

### `packages/tools/src/native-pack.ts::privateDependencyGaps`

A published package that depends on a private one cannot be installed. Dependencies,
peer dependencies and optional dependencies count; devDependencies are not installed
with a package.

### `packages/tools/src/native-pack.ts::ExportMap`

A package manifest's `exports`: each subpath's conditions and the file each one names.

### `packages/tools/src/native-pack.ts::exportGaps`

What a packed manifest's exports get wrong: a subpath the workspace exports that
the pack does not (outside the workspace-only list), and a condition naming a
file the pack does not hold. The workspace exports some entries from `src`, so
that tree-sitter's run of a grammar and semmetree's own builds resolve them with no
`dist`; a package ships only `dist`, so `publishConfig.exports` replaces the map
when pnpm packs it. That replacement is whole, so a subpath added to `exports`
alone would vanish from the published package.

### `packages/tools/src/native-pack.ts::linkedCopies`

The libraries that must sit beside an addon for it to load: the platform's engine library and each std library the image names. What ships in a per-platform package, what such a package must hold and what a compiled executable embeds are all this list.

### `packages/tools/src/native-pack.ts::nativePackGaps`

The files a packed grammar package must hold for its native binding and does not: the loader, its typings, and a binary for each required platform suffix. The caller chooses the suffixes — the host's alone for a development pack, every declared target for a release — so one check serves both. `unexpectedNativeBinaries` is the other direction: binaries in the pack outside those suffixes. The binding directory is packed whole and local builds accumulate in it, so a release also has to be free of a binary for a target that is no longer declared; a development pack is not checked for extras.

### `packages/tools/src/native-pack.ts::hostAddonStamp`

The engine stamp of a grammar's host addon in a tree (`engineStampOf`), which names the engine build it links. The paired runner's library kind reads it for every stable grammar of each measured tree.

### `packages/tools/src/native-pack.ts::hostInstallSize`

The bytes a consumer on this host installs of a grammar, from one tree: the grammar package as `npm pack` reports it unpacked, plus the host's platform package, which napi assembles in the package's `npm` folder from the tree's own build and which is removed again afterwards. A tree whose `npm` folder already holds packages, such as a release's staging, is refused, so sizing never replaces them. The paired runner's library kind reads it for each measured tree.

### `packages/tools/src/scripts/published-shape.ts::module`

Checks a grammar package as a consumer receives it. It packs `@semmetree/types`, `@semmetree/common` and each grammar with `pnpm pack` (which rewrites `workspace:*` to versions), runs `nativePackGaps` over each grammar tarball, installs the tarballs into a directory under the system temp directory — outside the workspace, so nothing resolves through workspace links or source aliases — and there creates an engine, parses a sample and renders it back. Failures the workspace hides show up here: a binary missing from `files`, a loader path that only resolves in the repo, a dependency that is not declared. A types file type-checked there reads a portable path through the map that each bound grammar's package exports, so a map that is missing or resolves to `any` fails. `--release` requires a binary for every target in `NATIVE_TARGETS` and no other binary; without it the host's binary is enough. The temp directory is removed when the run ends, pass or fail.

### `packages/tools/src/probe/ast-diff.ts::run`

Compares the tree-sitter parse trees of two files with the validator's comparison (`astStructuralDiff`), so two renderings of one source can be shown to have the same tree without a second comparer. Both files are parsed with the grammar's own parser (the semmetree-built wasm, so the kinds are the grammar's, variant kinds included), and the diff walks visible children: kind, field names, named and anonymous children, leaf text. Whitespace and trivia between tokens are not nodes and do not count; comments are compared as extras. It exits non-zero and names the first differing path when the trees differ.

### `packages/tools/src/scripts/collect-baseline.ts::GrammarEntry`

One grammar's validator results and parity fixtures, with `kinds`: the validators' kind enumeration, sorted, as the render-body catalog `deriveRuleKinds` reads it (the kinds read-render-parse, factory storage and the corpus-coverage census test). A kind departs when it leaves `kinds`, so a kind that becomes a supertype, and so loses its render body, departs. `from` also tests leaf kinds that have no render body. They are not in `kinds`, so a case lost under one of them is never a departure, and fails unless the row is declared. `kinds` is optional so that a baseline collected before it existed still loads, explaining no drop.

### `packages/tools/src/scripts/collect-baseline.ts::ValidatorResult`

One validator's counts and failing kinds. `casesByKind` counts its cases under the kind each tests, every case once, summing to `total`: one per kind for `coverage` (under the render-body name it checks) and for `from`, one per corpus candidate for `factoryStorage`, and one per rendered built node, over both surfaces, for `builtRenderParse`. `roundtrip` counts corpus rows and records none. It is optional for the same reason as `GrammarEntry`'s `kinds`.

### `packages/tools/src/scripts/collect-baseline.ts::ParityFixtures`

The render fixtures replayed for a grammar: counts, failures by kind id, and the fixtures the regen left out. `casesByKind` counts the fixtures under their `pattern`, the kind each was generated for.

### `packages/tools/src/scripts/collect-baseline.ts::DeclaredRowChange`

One row's declared change in `baselineCounterChange`: its counters before (`from`) and after (`to`), and, for cases moved or lost by kinds that did not depart, `cases`, naming each such kind with its count in the base and in the head.

### `packages/tools/src/scripts/collect-baseline.ts::BackendBaseline`

A backend's validation baseline: its validators and its parity fixtures per grammar.

### `packages/tools/src/scripts/collect-baseline.ts::CaseCountChange`

A change in the number of cases a row records.

### `packages/tools/src/scripts/collect-baseline.ts::DeclaredCounters`

The counters a change declares.

### `packages/tools/src/scripts/check-baseline-regression.ts::module`

```text
check-baseline-regression.ts — the validation ratchet.

Reads two `BackendBaseline` JSONs (the PR's base and head versions of
`packages/tools/baselines/<backend>.json`) and applies the verdict
rules below.

Exits 0 when the head is at-or-better than the base on every tracked
metric; exits 1 otherwise. On failure, prints a JSON object naming
the offending field path so the CI log points reviewers at the regression.

Every row the head records is compared: each validator and the parity
fixtures of each grammar. A row the base does not record (a validator
or grammar the change adds) is compared against zero counts, so it
has nothing to lose and each failure it brings is a rise.

The six fail conditions:
  1. Pass-count drop — any of `validators.{from,coverage,roundtrip,
     factoryStorage,builtRenderParse}.pass`, `validators.{roundtrip,
     factoryStorage,builtRenderParse}.astMatchPass`, `parityFixtures.pass`,
     per grammar. This is what
     actually guards regressions; rule 2 below is a coarser tripwire on
     top of it. A kind departs by name: it is in the base's `kinds` and
     missing from the head's; with no `kinds` on either side, no kind
     departs. In a row whose base records its cases by kind
     (`casesByKind`), every kind is compared on its own, whether or not
     the row's pass fell, and the head must record them too: a kind that
     did not depart (one still in `kinds`, or a key that is not one of
     the base's kinds) may not lose a case unless `baselineCounterChange`
     declares the row and names each such kind in its `cases`, with the
     base's and the head's counts (`case-loss`). A departed kind's lost
     cases are allowed and listed in the passing verdict. A gain never
     offsets a loss. A pass drop whose row's fail count (`total - pass`)
     rose is a regression, declared or not. One whose fail count did not
     rise is cases leaving the row, held as its case loss: each lost case
     belongs to a departed kind or to a kind the declaration names with
     its counts. Either explains the drop only when the head's row fails
     no case for that metric: in a row that still fails, a failing case
     leaving would hide a kept case that began to fail. A row whose base
     records no cases by kind has no case loss to declare, so its pass
     drop is a regression; `roundtrip` counts corpus rows and records no
     cases by kind. A declaration states its reason. The aggregate
     `totals` are sums of the rows and are not compared.
  2. Total drop — a row whose base records no cases by kind
     (`roundtrip`, or any row of a base collected before inventories)
     lost cases while its pass held, so failing cases left it, unless
     `baselineCounterChange` declares that row with `from` equal to the
     base's counters and `to` equal to the head's. A row that lost a
     pass is rule 1's. A row whose base
     records cases by kind is held case by case under rule 1, so a
     departed kind takes its cases, failing ones included, with no
     declaration.
     A declared row's counters are its `total` and each count it
     compares: `pass`, and for a roundtrip validator `astMatchPass`,
     which a declaration that omits it states equal to its `pass`.
     The head record's declaration is read from the head itself, or,
     for a freshly collected head, from the committed record named by
     `--declared`. Once the head merges, the base equals `to` and the
     declaration is inert.
  3. Fail rise — a row's fail count (`total - pass`, and for a roundtrip
     validator `total - astMatchPass`) rose, for any validator or the
     parity fixtures of any grammar, unless `baselineCounterChange`
     declares that row with `from` equal to the base's counters and `to`
     equal to the head's. A row the base does not record is declared
     `from` `{ pass: 0, total: 0 }`. A pass that falls alongside the
     rise is already a pass-count drop under rule 1, which runs first.
     `totals.fail` is the sum of the rows, so it cannot rise unless a
     row does.
  4. Schema violation — missing keys, unsorted arrays, missing
     `formatDeferredKinds` / `formatDeferredByKind`.
  5. Format-deferred-count rise — for any validator the base records,
     `length(failingKinds) + length(formatDeferredKinds)`, and for the
     parity fixtures the number of `failingByKind` and
     `formatDeferredByKind` ids, may grow by no more than the row's
     total did, and only while its pass held: new cases that fail,
     whose count rule 3 holds to a declaration. Items may MOVE from the
     failing list into the format-deferred one; only the SUM is
     checked. A kind the head adds (in its `kinds`, not the base's) is
     not counted in the head's list: a kind that splits or is renamed
     lists its failing parts under new names, and rule 3 holds their
     failures. A row whose fail rise rule 3 finds declared is not held
     to the allowance: one new failing case can list several kinds.
  6. Left-out rise — the PER-GRAMMAR SUM of `parityFixtures.
     leftOutByKind` may not grow: a render fixture the regen leaves out
     is a kind whose template no longer reproduces its source, and it
     must fail here rather than vanish from the fixture set. The sum,
     not each kind individually, is tracked — a kind rename moves
     fixtures between keys without changing how many don't reproduce.
     A grammar the base does not record starts from zero, so a grammar
     a change adds enters with no fixture left out.

Importable surface: `checkRegression(base, head): RegressionVerdict`.
The CLI wrapper (bottom of file) reads `--base <path>` and `--head <path>`
and calls the same function.
```

### `packages/tools/src/commands.ts::GrammarCounts::portableRoundTrip`

The round-trip result for the grammar, when it ran.

### `packages/tools/src/commands.ts::ALL_CLI_BACKENDS`

The backends the `validate` commands validate against: native alone, the only render engine there is. `CliBackend` is its element type.

### `packages/tools/src/history.ts::ValidationRun::portableRoundTripPass`

The number of round-trip entries that passed.

### `packages/tools/src/history.ts::ValidationRun::portableRoundTripTotal`

The number of round-trip entries.

### `packages/tools/src/history.ts::ValidationRun::portableRoundTripAstMatchPass`

The number of round-trip entries whose syntax tree matched.

### `packages/tools/src/history.ts::ValidationRun::portableRoundTripCarriedNodes`

The number of nodes the reads keep whole in their structures, over every round-trip entry. A node kept because of a parse error is not counted. Samples recorded under `portableRoundTripCarried` counted the entries that keep a node, so the two do not compare.

### `packages/tools/src/history.ts::ValidationRun::builtRenderParseSpellingNormalized`

The count of built-render parses that matched only after spelling normalization.

### `packages/tools/src/history.ts::ValidationRun::readRenderParseShallowSpellingNormalized`

The count of shallow read-render-parse matches that needed spelling normalization.

### `packages/tools/src/history.ts::ValidationRun::readRenderParseSpellingNormalized`

The count of read-render-parse matches that needed spelling normalization.

### `packages/tools/src/probe/stages.ts::run`

`semmetree tool probe-stages`: one kind's rule as each compiler phase leaves it (evaluate, link, normalize, simplify), the assembled node, its interface and its template, as JSON. The template is emitted without join facts (`NO_JOINS`), so a fixed token's own seams are absent from it while generation emits them: Java's `method_declaration` ends in `choice(field('body', block), ';')`, whose `;` arm is plain text here and `[seam semi_before, ";"]` in generation, and the two take different paths through `emitChoice`. A template fix seen here is confirmed by generating the grammar.

### `packages/tools/src/scripts/record-test-run.ts::VitestJsonAssertionResult`

One assertion in a vitest JSON report's `assertionResults`. `fullName` is the assertion's full title; `failureMessages` holds the messages of a failed assertion, first message first.

### `packages/tools/src/scripts/record-test-run.ts::VitestJsonTestResult`

One test file in a vitest JSON report's `testResults`. `message` is the file-level message, the reason a file with no assertion results failed (a collection or load failure).

### `packages/tools/src/scripts/test-failures.ts::TestFailuresOptions`

Options for `run`: the report path (default `.vitest-report.json` in the working directory), whether to print JSON, and how many examples each group shows.

### `packages/tools/src/scripts/test-failures.ts::FailureGroup`

One group of failures that share a signature: the number of failures, the count per package (the `packages/<name>/` segment of the test file, or `(root)`), and up to the requested number of examples as `<repo-relative file> > <full name>`, or the file alone for a file-level failure.

### `packages/tools/src/scripts/test-failures.ts::FailureSummary`

The grouped result: total failures, the groups in order, and the split between failed assertions and failed files (suite errors, or files with no failing assertion). `failures` equals `failedTests + failedFiles`.

### `packages/tools/src/scripts/test-failures.ts::summarizeFailures`

Groups the failures of a parsed vitest JSON report. A failure is one failed assertion, or one failed test file that has a suite error (a non-empty file message, such as a failing `afterAll`) or no failing assertion. A file with a failed test and a suite error contributes both. Its signature is the headline of its first failure message, with ANSI escapes removed, file paths replaced by `<path>` (a comma-separated list of them collapsed to one `<path>`), each digit run replaced by `#`, and the text from the first ` on <Type>._<slot>` defect location onward dropped. The headline is the first non-empty line, except that an `Error: Command failed:` wrapper yields its first later line that starts with an error name. Nothing else is normalized, so a kind name in the message survives into the signature. Groups are sorted by count descending, then by signature. Throws when the failed assertion count differs from the report's `numFailedTests`, so a report that does not add up is never summarized silently. Throws when the report says `success: false` and names no failure, so a failed run never prints zero failures.

### `packages/tools/src/scripts/test-failures.ts::formatFailureSummary`

Renders a summary as plain text: each group's count and signature, its per-package counts, and its examples, followed by the totals line.

### `packages/tools/src/scripts/test-failures.ts::run`

Reads the vitest JSON report, summarizes it, and prints the text or JSON form. With `against`, compares it with an older report instead and prints the comparison. Returns 0 when the report was read and grouped or compared, even when it holds failures. Returns 1, printing the reason to stderr, when a report cannot be read, is not a vitest report, or its failure count does not match `numFailedTests`.

### `packages/tools/src/scripts/test-failures.ts::FailureComparison`

The result of comparing two reports' failures by key: the failure counts of the current and the older report, the keys failing now but not in the older report (`new`), the keys failing in the older report but not now (`fixed`), and the count failing in both (`unchanged`).

### `packages/tools/src/scripts/test-failures.ts::compareFailures`

Compares the failures of a current report with an older one. A failure's key is `<checkout-relative file> | <full name>`, or, for a failed file with a suite error or no failing assertion, `<file> | (file) <first line of its message>`. Throws when a key occurs twice in one report, since a repeated key would make the comparison ambiguous. Throws when `new + unchanged` differs from the current report's failure count, or `fixed + unchanged` from the older report's, so a comparison that does not reconcile is never returned. A test absent from the older report counts as new, including one that was renamed.

### `packages/tools/src/scripts/vitest-report.ts::readVitestReport`

Reads one vitest JSON report from a path and checks that it is one: `testResults`, `numTotalTests` and `numFailedTests` must be present. Throws, naming the path, when it is not, so a file that is not a report is never read as one.

### `packages/tools/src/scripts/vitest-report.ts::checkoutRelativeNames`

Keys every file a report names by its path inside the checkout the report ran in, as a map from the file's name in the report to its key with `/` separators. The checkout is found from the files that still exist: each one's nearest ancestor with a `.git` entry, which must agree across them. Throws when none of the files exists, when existing files lie in more than one checkout, when a live file is in no checkout, or when any named file (deleted ones included) falls outside that checkout. So a deleted file keeps its key, and a removed worktree, even one nested in the main checkout, is refused rather than named after its parent.

### `packages/tools/src/scripts/test-durations.ts::TestDurationsOptions`

Options for `run`: the report path (default `.vitest-report.json` in the working directory), whether to print JSON, and how many of the slowest tests to show.

### `packages/tools/src/scripts/test-durations.ts::FileDuration`

One test file's row: its checkout-relative path, its duration in milliseconds (the report's end time minus its start time, which is the time the file held a worker), and the number of assertions it ran.

### `packages/tools/src/scripts/test-durations.ts::SlowTest`

One test's duration: its checkout-relative file, a ` > `, and its full name, with the duration the reporter recorded for it in milliseconds. Tests the reporter gave no duration (skipped ones) are not listed.

### `packages/tools/src/scripts/test-durations.ts::DurationSummary`

The duration result: the per-file rows, longest first, the worker time (the sum of the per-file durations), and the slowest tests, longest first.

### `packages/tools/src/scripts/test-durations.ts::summarizeDurations`

Builds the duration summary of a parsed vitest JSON report. A file's duration is its end time minus its start time; a file without both times, or one that ends before it starts, throws, so a report whose timing is missing is never summarized with a silent zero. Throws when the sum of the printed rows differs from the sum over the report's files, so worker time always equals the per-file durations it is printed beside. Keeps the `slowest` longest tests, ties broken by name.

### `packages/tools/src/scripts/test-durations.ts::run`

Reads the vitest JSON report and prints its per-file durations, the slowest tests and the worker-seconds, as text or JSON. Returns 0 when the report was summarized. Returns 1, printing the reason to stderr, when the report cannot be read, is not a vitest report, or lacks the timing a duration needs.

### `packages/tools/src/scripts/grammar-rule.ts::GrammarRuleOptions`

Options for `run`: the grammar whose `.smtree/src/grammar.json` is read, and the rule name to print.

### `packages/tools/src/scripts/grammar-rule.ts::GrammarJsonRule`

One rule node of a tree-sitter grammar.json: its `type` and the fields that type carries (`name` for a symbol or field, `value` for a string, pattern, alias or precedence, `named` for an alias, `content` for a wrapper, `members` for a sequence or choice).

### `packages/tools/src/scripts/grammar-rule.ts::formatRule`

Prints one grammar.json rule in compact form: `seq(...)`, `choice(...)`, `opt(x)` for a choice of one rule and a blank, `repeat`, `repeat1`, `field(name, x)`, `alias(x, name)` for a named alias or `alias(x, "text")` otherwise, `token`, `immediate_token`, `prec(n, x)` with `prec.left`, `prec.right` and `prec.dynamic` for the variants, symbols by name, strings quoted and patterns between slashes. Throws on a rule type it does not know, so a grammar that gains a new rule type is refused rather than printed wrongly.

### `packages/tools/src/scripts/grammar-rule.ts::grammarRule`

Reads the grammar.json at a path and returns the named rule in compact form. Throws, naming the kind and the path, when the grammar has no rule of that name.

### `packages/tools/src/scripts/grammar-rule.ts::run`

Prints one rule of `packages/<grammar>/.smtree/src/grammar.json` in compact form. Returns 0 when the rule was printed. Returns 1, printing the reason to stderr, when the grammar.json cannot be read, has no rule of that name, or holds a rule type the printer does not know.

### `packages/tools/src/scripts/type-errors.ts::TypeErrorsOptions`

Options for `run`: the type-check log to read, and whether to print JSON.

### `packages/tools/src/scripts/type-errors.ts::PackageTypeErrors`

One package's distinct errors, each counted in the package that holds its file, and the number of projects that reported them.

### `packages/tools/src/scripts/type-errors.ts::TypeErrorSummary`

The type errors of a type-check log: the error records, the distinct errors (each counted once), the repeats (records beyond the first for each distinct error), and the packages in order of their distinct-error counts, most first.

### `packages/tools/src/scripts/type-errors.ts::summarizeTypeErrors`

Counts the distinct type errors of a type-check log per package that holds their file. A project's record is resolved against the `packages/<name> type-check:` prefix that reported it, so a file shared by several projects (each re-checking it through a relative import) gives one key: its path, line, column and code. The total is the number of `error TS` records, counted by a regex independent of the parser. Refuses a log whose records do not all parse, whose distinct per-package counts disagree with the distinct keys, or whose distinct errors plus repeats do not add up to the records. Each package row also says how many projects reported its errors.

### `packages/tools/src/scripts/type-errors.ts::run`

Reads a type-check log and prints its per-package error counts and total, as text or JSON. Returns 0 when the log was counted. Returns 1, printing the reason to stderr, when the log cannot be read or is not fully read.

### `packages/tools/src/scripts/cargo-test-tally.ts::CargoTestTallyOptions`

Options for `run`: the cargo test log to read, the storage label the run used (printed with the totals, not inferred from the log), and whether to print JSON.

### `packages/tools/src/scripts/cargo-test-tally.ts::CargoTestBinaryTally`

One test binary's totals: the name from its `Running` or `Doc-tests` line, and the passed, failed and ignored counts from its `test result:` line.

### `packages/tools/src/scripts/cargo-test-tally.ts::CargoTestTally`

The tally of one cargo test run for one storage: the storage label, the passed, failed and ignored totals across its binaries, whether the per-test lines checked those totals (`perTestChecked`), and each binary's own totals.

### `packages/tools/src/scripts/cargo-test-tally.ts::summarizeCargoTests`

Tallies a cargo test log. Each binary's totals come from its `test result:` line, and the crate name from the `Running` or `Doc-tests` line before it. When the log has per-test lines (`test ... ok`, `FAILED`, `ignored`, with or without a reason), their counts must equal the summed passed, failed and ignored, and the result has `perTestChecked` set. Throws when they disagree. A log with no per-test lines (a filtered or compacted run) is tallied from its result lines alone, with `perTestChecked` false, so the output says the per-test check was not run. Throws when the log has no result line at all.

### `packages/tools/src/scripts/cargo-test-tally.ts::run`

Tallies the cargo test log and prints the per-binary and total passed, failed and ignored counts, labelled with the storage, as text or JSON. Returns 0 when the log was tallied. Returns 1, printing the reason to stderr, when the log cannot be read, has no result line, or its totals do not match its per-test lines.

### `packages/tools/src/scripts/project-oracle.ts::projectCases`

Reads every labeled case under a directory, by grammar and then by case. A case is a folder with its sources and an `expected.json`, which lists the case's roots. A root has a label, its file and its sites. A site is one name in the source: a label no other site in the case has, the text it spells, its interval in UTF-8 bytes (`at`), and what is expected there:

- **`declares`, `uses`:** the target the name declares or uses, so a target's declarations and usages are read off its sites and written nowhere else. A name that does both, such as python's `total = 0`, gives the same target twice.
- **`reads`, `writes`:** what a usage does. It reads unless the case says otherwise.
- **`namespaces`:** the sides of its target the site has, where a target has several, as a typescript constant and type of one name do. A site without it has every side.
- **`unresolved`:** the reason the name has no target.

`supplied` lists the targets the language itself supplies, such as python's `print`, which nothing in the case declares. The expectations come from the language's rules, checked with its compiler, never from a resolver or a language server.

### `packages/tools/src/scripts/project-oracle.ts::projectCase`

Checks one case and returns it. Throws when an interval doesn't hold exactly the bytes of the site's text, when two sites share a label or a place, when two roots share a label, when a site has neither a target nor a reason, or both, or two targets, when a reason isn't one of the resolver's, when a site that is no usage reads or writes, when a usage does neither, and when no site declares a usage's target on the side it uses, unless the language supplies it.

### `packages/tools/src/scripts/project-oracle.ts::ProjectCase`

A checked case: its name (`<grammar>/<case>`), the text of each root by label, and its sites in the order they are written.

### `packages/tools/src/scripts/project-oracle.ts::Site`

A place a name stands: its root's label and its byte span there. Two sites are the same when both match.

### `packages/tools/src/scripts/project-oracle.ts::LabeledSite`

A site of a case, with its label and what is expected there: its target, the sides of it the site has, whether it declares the target and how it uses it, or the reason it has no target.

### `packages/tools/src/scripts/project-oracle.ts::UNRESOLVED_REASONS`

The reasons a name can have no target, as the project's calls give them. `member` is a name that needs a type to resolve, such as `length` in `x.length`, so its count is the number of names outside the resolver's scope. No case has `retired-target`, which needs an edit, or `unclassified`, which is a gap in a grammar's bindings and never the right answer.

### `packages/tools/src/scripts/project-oracle.ts::ResolvedSite`

A resolver's answer for one site: its target's address, declaration sites and usages, or the reason it has no target. The type takes one or the other whole, so an answer can't leave out its usages.

### `packages/tools/src/scripts/project-oracle.ts::UsageSite`

A site that uses its target, and whether it reads it, writes it or does both.

### `packages/tools/src/scripts/project-oracle.ts::ServedSite`

A language server's answer for one site: the places it gave as definitions, none when it found nothing, or `undefined` when the site is outside what is measured and the server wasn't asked. The caller states which, so a lost answer can't pass for a site left out. A place outside the project has a root the case doesn't name, such as the file's address.

### `packages/tools/src/scripts/project-oracle.ts::compareResolver`

Compares a resolver's answers with a case and returns what is wrong, one line for each, naming the case and the site. An empty list means every site was answered once with exactly its declarations and usages, or exactly its reason. A reason beside a target is wrong. A declaration or usage too many counts as much as one too few, because a matching location alone doesn't show that the others are right, and a usage is matched with what it does, so a write given as a read is wrong. The sites of one target must have one address, by `===`, and no other target's site may have it. A site with no answer, a site with several, and an answer at a place the case doesn't label are wrong too.

### `packages/tools/src/scripts/project-oracle.ts::compareServer`

Compares a language server's definitions with a case. A server can say less than a resolver without being wrong, so each kind of answer is counted apart, and every site is counted once:

- **`agreements`:** a site with a target and exactly its declarations, or a name the server places outside the project that is `missing-context` in the case or that the language supplies.
- **`unresolved`:** by reason, a site the case leaves unresolved where the server found nothing either.
- **`excluded`:** a site stated as not asked about.
- **`unanswered`:** a site with a target where the server found nothing.
- **`partial`:** some of a target's declarations and nothing else. For a call of an overload, TypeScript's server names only the signature the call matches.
- **`disagreements`:** everything else, with both answers, including a site with no answer or several. An answer at a place the case doesn't label is added here.

### `packages/tools/src/scripts/project-oracle.ts::PositionEncoding`

The unit a language server counts a character's position in, as the client and the server agree at startup. rust-analyzer can use UTF-8; TypeScript's server names none, which means UTF-16.

### `packages/tools/src/scripts/project-oracle.ts::serverSpans`

Turns a language server's ranges in one source into byte spans. A line ends at a line feed, at a carriage return, or at both together, as the protocol says, and a position past its line's end stands at that end. Throws for a line past the source's last one, a character that is negative, fractional or infinite, a position inside a character, and a range that ends before it starts, since each shows that the server read another text or another encoding.

### `packages/tools/src/built.ts::runsBuilt`

Whether this module runs from built output (`dist`), not its TypeScript source.

### `packages/tools/src/built.ts::buildProjects`

Every package's `tsconfig.build.json` under a tree's `packages/`: the projects a check of the whole tree hands `staleBuilds`.

### `packages/tools/src/built.ts::staleBuilds`

The build projects a non-dry `tsrs --build` would rebuild in a tree (this one unless given), starting from the given `tsconfig.build.json` projects and following their references transitively, as `tsrs --build --dry --verbose` reports them. A project neither given nor referenced is not asked about, so its build may be out of date without appearing.

### `packages/tools/src/built.ts::measureBuilt`

Refuses a measurement that would time code other than what its sources say. The tool must run from built output, and every build the run loads must be current: the project holding the entry script (`process.argv[1]`, the CLI or a tools script) and the build project of each grammar the run loads, with their references (`staleBuilds`). A grammar the run does not load is not checked, so one package that fails to build stops only the measurements that load it. Callers pass the grammars they load: every stable grammar for `collect-baseline`; the one grammar for `trivia-timing`; none for `paired-refs`, whose gate checks each measured tree's builds itself (`buildProjects`). On success it sets `NODE_ENV` to `production` unless already set.

### `packages/tools/src/codegen-surface.ts::assembledRuleOf`

The rule a node was assembled from, read from the compilation's tables: a compound's render rule, a list's or a leaf's simplified rule. A keyword or punctuation the catalog supplies has no entry, and its rule is its own text. The discovery tools read it, since a node holds no rule.

### `packages/tools/src/native-pack.ts::moduleSpecifiersOf`

Every module specifier a source text names: an import, an export or namespace export with a `from`, an `import()` type and a dynamic `import()` call, read from the syntax tree.

### `packages/tools/src/native-pack.ts::forwardedSubpaths`

The export subpaths of `pkg` that the sources under `sourceDir` name (`moduleSpecifiersOf`), read from the sources so the list is never written by hand. The published guard asks it which of `@semmetree/model`'s subpaths `@semmetree/common` forwards: those are published, and the rest are workspace-only.

### `packages/tools/src/native-pack.ts::unforwardedExportGaps`

One gap for each published subpath that nothing forwards.

### `packages/tools/src/read-stdin.ts::readStdin`

All of standard input, or of the stream given, read to its end as UTF-8 text. It takes a stream that hands over bytes and one that already decodes them.

### `packages/tools/src/rust-source.ts::readRust`

Parses Rust source with semmetree's own rust engine and hands the file's items to a reader, while the engine is alive. Tools that read semmetree's Rust go through it, so a change in layout changes nothing they see. The engine's packages and addon must be built.

### `packages/tools/src/rust-source.ts::RustSourceEngine`

The rust engine `readRust` parses with.

### `packages/tools/src/rust-source.ts::RustStatement`

A top-level item of a parsed Rust file.
