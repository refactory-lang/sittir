import { evaluatePackage, readsGrammarBindings, type PackageEvaluationOptions } from '../dsl/evaluate-package.ts';
import { loadPackageIdTables, upstreamLanguageOf } from './generated-metadata.ts';
import type { GrammarPackage } from '../grammars.ts';
import { treeParser, type TreeParser } from '../engine-loader.ts';
import { stampReservedWordsets } from './model/reserved-wordsets.ts';
import { stampConfigFacts } from './model/node-map.ts';
import { deriveSurface } from './model/surface.ts';
import { hydrateSlotRefs, type AssembledNodeMap } from './assemble.ts';
import { conflictRecords } from './diagnostics/conflicts.ts';
import { dynamicPrecedenceRecords } from './diagnostics/dynamic-precedence.ts';
import { placementRecords } from './diagnostics/placement.ts';
import { CompilePhaseFailed, type AssembledDiagnosis, expectationsInEitherSpelling, collectGrammarDiagnosticsForGrammar, evaluateRecords, GrammarDiagnosticError, SURFACED_COMPILER_CODES } from './diagnostics/grammar-diagnostics.ts';
import { blockedRecords } from '@semmetree/model/grammar-diagnostics';
import type { SlotGroupingDiagnostic } from './diagnostics/slot-grouping.ts';
import { DiagnosticSink, EmitHaltedError } from '../types/diagnostics.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { RawGrammar, LinkedGrammar, NormalizedGrammar } from './types.ts';
import { collectGeneratedKindEntries, orderKindEntries, predictedIdTablesOf, type GeneratedIdTables } from '../dsl/symbol-table.ts';
import { diagnoseEvaluationStages, type StageDiagnoses } from './stage.ts';
import { authoredRuleNames, diagnoseRuleCauses, judgesWitnessText } from './diagnostics/rule-causes.ts';
import { diagnosePatchSites, labelPatchSites } from './diagnostics/patch-sites.ts';
import { deriveDiagnosticRecords, type DiagnosticRecord } from './diagnostics/diagnostic-records.ts';

export interface Compilation {
	readonly grammar: string;
	readonly package: GrammarPackage;
	readonly generatedIdTables: GeneratedIdTables;
	readonly evaluated: RawGrammar;
	readonly raw: RawGrammar;
	readonly linked: LinkedGrammar;
	readonly normalized: NormalizedGrammar;
	readonly nodeMap: AssembledNodeMap;
	readonly diagnostics: DiagnosticSink;
	readonly slotGroupingDiagnostics: readonly SlotGroupingDiagnostic[];
	readonly grammarDiagnostics: readonly GrammarDiagnostic[];
	readonly surfacedCompilerAt: number;
	readonly stages?: StageDiagnoses;
	readonly diagnosticRecords: readonly DiagnosticRecord[];
}

export interface CompileGrammarConfig {
	readonly package: GrammarPackage;
	readonly generatedIdTables?: GeneratedIdTables;
	readonly allowDiagnostics?: ReadonlySet<string>;
	readonly evaluation?: PackageEvaluationOptions;
}

export async function compileGrammar(cfg: CompileGrammarConfig): Promise<Compilation> {
	const grammar = cfg.package.name;
	const bound = readsGrammarBindings(cfg.package, cfg.evaluation);
	const evaluated = await evaluatePackage(cfg.package, cfg.evaluation);
	const generatedIdTables = cfg.generatedIdTables ?? (await evaluationIdTables(cfg.package, cfg.evaluation, evaluated));
	const diagnosis = await diagnosePackageGrammar(cfg.package, { grammar, evaluated, generatedIdTables, allowDiagnostics: cfg.allowDiagnostics });
	if (!diagnosis.passed) throw new GrammarDiagnosticError(diagnosis.blocked, diagnosis.grammarDiagnostics, diagnosis.assembled);
	const { stages, grammarDiagnostics, diagnosticRecords } = diagnosis;
	const { surfacedCompilerAt } = diagnosis.assembled;
	const { raw, linked, normalized, nodeMap, compilerDiagnostics, slotGroupingDiagnostics } = diagnosis.assembled.collected;

	if (!bound) nodeMap.unbound = true;
	carryingRecords({ grammar, records: grammarDiagnostics }, () => completeNodeMap(diagnosis.assembled.collected, grammar));

	return {
		grammar,
		package: cfg.package,
		generatedIdTables: linked.generatedIdTables,
		evaluated,
		raw,
		linked,
		normalized,
		nodeMap,
		diagnostics: compilerDiagnostics,
		slotGroupingDiagnostics,
		grammarDiagnostics,
		surfacedCompilerAt,
		stages,
		diagnosticRecords
	};
}

export function withOwnModel(compilation: Compilation): Compilation {
	const { grammar, evaluated, generatedIdTables } = compilation;
	const collected = collectGrammarDiagnosticsForGrammar({ rawGrammar: evaluated, generatedIdTables });
	const { raw, linked, normalized, nodeMap, compilerDiagnostics, slotGroupingDiagnostics } = collected;
	if (compilation.nodeMap.unbound === true) nodeMap.unbound = true;
	completeNodeMap(collected, grammar);
	return { ...compilation, raw, linked, normalized, nodeMap, diagnostics: compilerDiagnostics, slotGroupingDiagnostics };
}

export function completeNodeMap({ raw, linked, nodeMap }: ReturnType<typeof collectGrammarDiagnosticsForGrammar>, grammar: string): void {
	hydrateSlotRefs(nodeMap, {
		inline: new Set(raw.inline),
		spliced: linked.splicedNames,
		reportedAbsentNames: nodeMap.droppedKinds,
		grammar
	});
	stampReservedWordsets(nodeMap, orderKindEntries([...collectGeneratedKindEntries(linked.generatedIdTables)]));
	stampConfigFacts(nodeMap.nodes.values());
	deriveSurface({ nodeMap, generatedIdTables: linked.generatedIdTables });
}

export function carryingRecords(ctx: { readonly grammar: string; readonly records: readonly GrammarDiagnostic[] }, complete: () => void): void {
	try {
		complete();
	} catch (error) {
		if (!(error instanceof EmitHaltedError)) throw error;
		const blocking = (error.blocking as readonly GrammarDiagnostic[]).map((record) => (record.grammar === '' ? { ...record, grammar: ctx.grammar } : record));
		throw new EmitHaltedError(blocking, ctx.records);
	}
}

export async function evaluationIdTables(
	pkg: GrammarPackage,
	evaluation: PackageEvaluationOptions | undefined,
	evaluated: RawGrammar
): Promise<GeneratedIdTables> {
	return readsGrammarBindings(pkg, evaluation) ? loadPackageIdTables(pkg) : predictedIdTablesOf(evaluated);
}

export interface DiagnoseGrammarConfig {
	readonly grammar: string;
	readonly evaluated: RawGrammar;
	readonly generatedIdTables: GeneratedIdTables;
	readonly allowDiagnostics?: ReadonlySet<string>;
	readonly upstreamParser?: TreeParser;
	readonly authoredParser?: TreeParser;
}

interface GrammarDiagnosisFacts {
	readonly stages?: StageDiagnoses;
	readonly grammarDiagnostics: readonly GrammarDiagnostic[];
	readonly blocked: readonly GrammarDiagnostic[];
}

export type GrammarDiagnosis =
	| (GrammarDiagnosisFacts & { readonly passed: false; readonly assembled?: AssembledDiagnosis })
	| (GrammarDiagnosisFacts & {
			readonly passed: true;
			readonly assembled: AssembledDiagnosis;
			readonly diagnosticRecords: readonly DiagnosticRecord[];
		});

export async function diagnosePackageGrammar(
	pkg: GrammarPackage,
	cfg: Omit<DiagnoseGrammarConfig, 'upstreamParser' | 'authoredParser'>
): Promise<GrammarDiagnosis> {
	const judgesText = judgesWitnessText(cfg.evaluated);
	using upstreamParser = judgesText ? treeParser(await upstreamLanguageOf(pkg)) : undefined;
	const authored = judgesText ? (cfg.generatedIdTables.parser ?? (await loadPackageIdTables(pkg)).parser) : undefined;
	using authoredParser = authored ? treeParser(authored.language) : undefined;
	return diagnoseGrammar({ ...cfg, upstreamParser, authoredParser });
}

export function diagnoseGrammar(cfg: DiagnoseGrammarConfig): GrammarDiagnosis {
	const { grammar, evaluated, allowDiagnostics } = cfg;
	const stages = evaluated.stages === undefined ? undefined : diagnoseEvaluationStages(evaluated.stages);
	const evaluatedRecords = evaluateRecords(evaluated);
	const evaluateDiagnostics = [
		...evaluatedRecords,
		...diagnoseRuleCauses({
			grammar,
			raw: evaluated,
			enriched: stages?.enriched,
			upstream: evaluated.stages?.raw.grammar,
			authored: evaluated,
			upstreamParser: cfg.upstreamParser,
			authoredParser: cfg.authoredParser
		}),
		...conflictRecords(evaluated),
		...dynamicPrecedenceRecords(evaluated),
		...placementRecords(evaluated)
	];
	const expectations = expectationsInEitherSpelling(evaluated);
	const evaluateBlocked = blockedRecords(evaluateDiagnostics, expectations, allowDiagnostics);
	if (evaluateBlocked.length > 0) return { passed: false, stages, grammarDiagnostics: evaluateDiagnostics, blocked: evaluateBlocked };

	let collected: ReturnType<typeof collectGrammarDiagnosticsForGrammar>;
	try {
		collected = collectGrammarDiagnosticsForGrammar({
			rawGrammar: evaluated,
			generatedIdTables: cfg.generatedIdTables
		});
	} catch (error) {
		if (!(error instanceof CompilePhaseFailed)) throw error;
		return { passed: false, stages, grammarDiagnostics: [...evaluateDiagnostics, ...error.carried, ...error.records], blocked: error.records };
	}
	const diagnosticRecords =
		stages === undefined
			? []
			: deriveDiagnosticRecords({
					stages,
					final: { diagnostics: [...evaluatedRecords, ...collected.diagnostics], ruleCatalog: collected.raw.ruleCatalog },
					authoredRules: authoredRuleNames(evaluated),
					patchSites: evaluated.patchSites ?? []
				});
	const patchSiteDiagnostics =
		stages === undefined ? [] : diagnosePatchSites({ grammar, sites: labelPatchSites(evaluated.patchSites ?? [], diagnosticRecords) });
	const grammarDiagnostics = [...evaluateDiagnostics, ...patchSiteDiagnostics, ...collected.diagnostics];
	const blocked = blockedRecords(grammarDiagnostics, expectations, allowDiagnostics);
	const surfacedCompilerAt = grammarDiagnostics.length - collected.surfacedCompilerCount;
	const assembled = { evaluated, collected, surfacedCompilerAt };
	if (blocked.length > 0) return { passed: false, stages, grammarDiagnostics, blocked, assembled };
	return { passed: true, stages, grammarDiagnostics, blocked, assembled, diagnosticRecords };
}

export function assertCompilation(compilation: Compilation): void {
	const halting = compilation.diagnostics.all().filter((d) => d.severity === 'fail' && !SURFACED_COMPILER_CODES.has(d.code));
	if (halting.length > 0) throw new EmitHaltedError(halting);
}
