export { run as compile, type CompileOptions, type CompiledExecutable } from './compile/compile.ts';
export { run as rebuildGaps, type RebuildGapsOptions } from './census/rebuild-gaps.ts';
export { run as syncBase, type SyncBaseOptions } from './sync-base.ts';
export { run as listKinds, type ListKindsOptions } from './discover/list-kinds.ts';
export { run as overrideCensus, type OverrideCensusOptions } from './discover/override-census.ts';
export {
	run as separatedLists,
	computeSeparatedListsCensus,
	type SeparatedListsOptions,
	type SeparatedListsCensus
} from './discover/separated-lists.ts';
export {
	run as assembleShapeCensus,
	computeAssembleShapeCensus,
	type AssembleShapeCensusOptions,
	type AssembleShapeCensus
} from './discover/assemble-shape-census.ts';
export { run as probeKind, type ProbeKindOptions } from './probe/kind.ts';
export { run as probeStages, type ProbeStagesOptions } from './probe/stages.ts';
export { run as variantDerivationProbe, type VariantDerivationProbeOptions } from './probe/variant-derivation.ts';
export { run as astDiff, type AstDiffOptions } from './probe/ast-diff.ts';
export { run as probeParity, type ProbeParityOptions } from './probe/parity.ts';
export { run as probeValidate, type ProbeValidateOptions } from './probe/validate.ts';
export { run as profile, type ProfileOptions } from './profile/failures.ts';
export { run as profileFactory, type ProfileFactoryOptions } from './profile/factory.ts';
export { run as pairedRefs, type PairedOptions } from './profile/paired.ts';
export { run as buildInstructions, buildInstructions as measureBuildInstructions, type BuildInstructions, type BuildInstructionsOptions } from './profile/build-instructions.ts';
export { redecide as pairedDecide, type RowChange } from './profile/paired-redecide.ts';
export { updateReference as pairedReference, type ReferenceOptions } from './profile/paired-reference.ts';
export { run as diffFailures, type DiffFailuresOptions } from './validate/diff.ts';
export { run as defectHistogram, type DefectHistogramOptions } from './validate/defect-histogram.ts';
export { run as dumpAstMismatches, type DumpAstMismatchesOptions } from './validate/dump-ast-mismatches.ts';
export {
	run as corpusCoverageCensus,
	computeCorpusCoverageCensus,
	type CorpusCoverageCensusOptions,
	type CorpusCoverageCensus
} from './validate/corpus-coverage-census.ts';
export {
	run as triviaPlacement,
	runTriviaPlacement,
	computeTriviaPlacementCensus,
	type TriviaPlacementOptions,
	type TriviaPlacementRow,
	type TriviaPlacementSummary,
	type TriviaPlacementCensus
} from './validate/trivia-placement.ts';
export {
	run as backerParity,
	computeBackerParity,
	type BackerParityOptions,
	type BackerParityFile,
	type BackerParityCensus
} from './validate/backer-parity.ts';
export { run as storageParity, type StorageParityOptions } from './validate/storage-parity.ts';
export {
	run as gapCensus,
	computeGapCensus,
	type GapCensusOptions,
	type GapCensus
} from './validate/gap-census.ts';
export {
	run as uncoveredContent,
	computeUncoveredContentCensus,
	type UncoveredContentOptions,
	type UncoveredContentRow,
	type UncoveredContentCensus
} from './validate/uncovered-content.ts';
export { run as checkBaseline, type CheckBaselineOptions } from './validate/baseline.ts';
export { run as propose14, type Propose14Options } from './validate/propose-14.ts';
export { run as glossaryKeys, type GlossaryKeysOptions } from './validate/glossary-keys.ts';
export { run as checkPerf, type CheckPerfOptions } from './validate/perf.ts';
export { run as encodeStack, type EncodeStackOptions } from './validate/encode-stack.ts';
export { run as nativeImages, type NativeImagesOptions } from './native-images.ts';
export { run as classify, type ClassifyOptions } from './discover/classify.ts';
export { run as phantomKinds, type PhantomKindsOptions } from './discover/phantom.ts';
export { run as fieldProvenance, type FieldProvenanceOptions } from './discover/provenance.ts';
export { run as inspectType, DEFAULT_NAMESPACES, type InspectTypeOptions } from './inspect/type.ts';
export { run as inspectRefs, type InspectRefsOptions } from './inspect/refs.ts';
export { run as grammarDiagnostics, type GrammarDiagnosticsOptions } from './inspect/grammar-diagnostics.ts';
export { run as walk, type WalkOptions } from './exercise/walk.ts';
export {
	run as codemodCorpus,
	runCodemodCorpus,
	rewriteWithInline,
	CODEMOD_CORPUS,
	type CodemodCorpusOptions,
	type CodemodCorpusFile,
	type CodemodCorpusResult
} from './exercise/codemod-corpus.ts';
export { run as defaultDiff } from './exercise/default-diff.ts';
export { run as triviaTiming, measureTriviaTiming, type TriviaTimingOptions, type TriviaTiming } from './profile/trivia-timing.ts';
export { run as exercise, type ExerciseOptions } from './exercise/roundtrip.ts';
export { emitParityFixtures, runRoundtripProbes } from './post-generate.ts';

// --- Canonical validation facade (absorbed from the former @semmetree/validator) ---
// Validation is a tool: it inspects the codegen product, so it lives here next to
// the probes/baseline/diff diagnostics it shares infrastructure with.
export {
	runFrom,
	runRt,
	runCoverage,
	runFactory,
	formatFromReport,
	formatFactoryStorageReport,
	formatReadRenderParseReport
} from './run.ts';

export type {
	Backend,
	FromValidationResult,
	FromValidationError,
	FactoryStorageResult,
	ReadRenderParseResult,
	ValidateReadRenderParseOptions,
	TemplateCoverageResult,
	CoverageIssue
} from './run.ts';

export { appendHistory, readHistory, historyPath } from './history.ts';
export type { ValidationRun } from './history.ts';

export { appendTestHistory, readTestHistory, testHistoryPath } from './test-history.ts';
export type { TestRun } from './test-history.ts';

export { recordTestRun, recordFromReport, formatReport as formatTestRunReport } from './scripts/record-test-run.ts';
export type { TestRunResult, VitestJsonReport } from './scripts/record-test-run.ts';
export { run as testFailures, type TestFailuresOptions } from './scripts/test-failures.ts';
export { run as testDurations, type TestDurationsOptions } from './scripts/test-durations.ts';
export { run as grammarRule, type GrammarRuleOptions } from './scripts/grammar-rule.ts';
export { run as typeErrors, type TypeErrorsOptions } from './scripts/type-errors.ts';
export { run as cargoTestTally, type CargoTestTallyOptions } from './scripts/cargo-test-tally.ts';

export {
	runCountsCli,
	runProbeFactoryCli,
	runHistoryCli,
	runValidationReportDiffCli,
	runTestHistoryCli,
	runTraceRtCli,
	resolveGrammars,
	resolveBackends
} from './commands.ts';
export { parseNodeStorage, parseRenderOptions } from './validate/common.ts';
export { run as emitFactorySource, type EmitFactorySourceOptions } from './emit/factory-source.ts';
export { run as hoistedCensus, type HoistedCensusOptions } from './census/hoisted.ts';
export { run as hoistCensus, type HoistCensusOptions } from './census/hoist.ts';
export { run as spelledTrivia, type SpelledTriviaOptions } from './census/spelled-trivia.ts';
export { run as textKindOverlap, type TextKindOverlapOptions } from './census/text-kind-overlap.ts';
export { runCompareParsers, type CompareParsersOptions } from './compare/parsers.ts';
export { runComparePublicNames, type ComparePublicNamesOptions } from './compare/public-names.ts';
export { run as bindingsInventory, type BindingsInventoryOptions } from './inventory/index.ts';
export { run as outputGate, type OutputGateOptions } from './output-gate/index.ts';
export { run as vocabularyFeatures, type VocabularyFeaturesOptions } from './vocabulary/index.ts';
export { bootstrapGrammar, type BootstrapGrammarOptions } from './bootstrap/grammar.ts';
export { fetchUpstreamCorpus, type CorpusSource, type FetchCorpusOptions } from './corpus/fetch.ts';
export { run as portableAdmission, portableAdmission as computePortableAdmission, formatAdmission, type AdmissionReport, type PortableAdmissionOptions } from './portable/admission.ts';
export { run as portableInputCensus, inputCensus, censusChanges, inputExceptions, type InputCensus, type InputExceptions, type InputRow, type PortableInputCensusOptions } from './portable/input-census.ts';
export { featureGuard, guardRows, heldBy, holdsSlot, holdsPath, UNHELD_SLOTS, type GuardRow, type Held } from './portable/feature-guard.ts';
