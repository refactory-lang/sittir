import { carryingRecords, completeNodeMap, type Compilation } from '../../compiler/compile.ts';
import { backtrackingRecord } from '../../compiler/diagnostics/pattern-backtracking.ts';
import { EXPECT_DIAGNOSTICS_STALE, type AssembledDiagnosis, expectationsInEitherSpelling, staleExpectEntries, withoutOrphanedGroups } from '../../compiler/diagnostics/grammar-diagnostics.ts';
import { blockedRecords } from '@semmetree/model/grammar-diagnostics';
import type { LinkedGrammar, NodeMap, RawGrammar } from '../../compiler/types.ts';
import { ruleListParts } from '../../dsl/rule-patterns.ts';
import { externalsReadAs } from '../../dsl/wire/render-as-visibility.ts';
import { EmitHaltedError, PICK_DIAGNOSTIC_CODES } from '../../types/diagnostics.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { textlessLeafKinds } from '../built-from-text.ts';
import { collectInteriors } from '../interior.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';

function externalsReadAsOf(raw: RawGrammar): (kind: string) => readonly string[] {
	const externals = new Set(ruleListParts(raw.externals ?? []).names);
	const sites = raw.upstreamAliasSites ?? [];
	const visibleAs = raw.visibleAs ?? {};
	return (kind) => externalsReadAs(kind, { externals, sites, visibleAs });
}

export function renderAsEntryRecords(nodeMap: NodeMap, linked: LinkedGrammar, raw: RawGrammar): GrammarDiagnostic[] {
	const externalsOf = externalsReadAsOf(raw);
	return withoutOrphanedGroups(
		raw,
		textlessLeafKinds(nodeMap, collectKindEntries(nodeMap, linked.generatedIdTables)).flatMap((kind) =>
			externalsOf(kind).map((external) => ({
				scope: 'grammar' as const,
				code: 'render-as-entry-missing',
				severity: 'error' as const,
				grammar: raw.name,
				ownerKind: external,
				message:
					external === kind
						? `'${external}' is an external scanner token with a factory and no text shape`
						: `'${external}' is an external scanner token, read as '${kind}', with a factory and no text shape`,
				proposal: `Give '${external}' a renderAs: entry in grammar.smtree.ts: renderAs: ($) => ({ ${external}: <the text it renders and reads as> }).`,
				canProceed: false,
				details: { kind, external }
			}))
		)
	);
}

export function interiorBacktrackingRecords(nodeMap: NodeMap, grammar: string): GrammarDiagnostic[] {
	return [...collectInteriors(nodeMap)].flatMap(([kind, interior]) => backtrackingRecord(grammar, kind, `The interior of '${kind}'`, interior.regex.slice(1, -1)) ?? []);
}

export interface SurfacedDiagnostics {
	readonly grammarDiagnostics: readonly GrammarDiagnostic[];
	readonly blocked: readonly GrammarDiagnostic[];
}

export interface SurfacedCompilation {
	readonly compilation: Compilation;
	readonly blocked: readonly GrammarDiagnostic[];
}

const RECORDS = new WeakMap<object, readonly GrammarDiagnostic[]>();

function surfacedRecordsOf(nodeMap: NodeMap, linked: LinkedGrammar, evaluated: RawGrammar): readonly GrammarDiagnostic[] {
	const known = RECORDS.get(nodeMap);
	if (known !== undefined) return known;
	const records = [...renderAsEntryRecords(nodeMap, linked, evaluated), ...interiorBacktrackingRecords(nodeMap, evaluated.name)];
	RECORDS.set(nodeMap, records);
	return records;
}

function placedAt(
	existing: readonly GrammarDiagnostic[],
	at: number,
	records: readonly GrammarDiagnostic[],
	evaluated: RawGrammar,
	allowDiagnostics: ReadonlySet<string> | undefined
): SurfacedDiagnostics {
	const spliced = records.length === 0 || existing.includes(records[0]!) ? existing : [...existing.slice(0, at), ...records, ...existing.slice(at)];
	const raised = spliced.filter((record) => record.code !== EXPECT_DIAGNOSTICS_STALE);
	const stale = staleExpectEntries(evaluated, raised, (code) => !(PICK_DIAGNOSTIC_CODES as readonly string[]).includes(code));
	return { grammarDiagnostics: [...raised, ...stale], blocked: blockedRecords([...records, ...stale], expectationsInEitherSpelling(evaluated), allowDiagnostics) };
}

export function surfaceCompilation(compilation: Compilation, allowDiagnostics?: ReadonlySet<string>): SurfacedCompilation {
	const { nodeMap, linked, evaluated } = compilation;
	const records = surfacedRecordsOf(nodeMap, linked, evaluated);
	const { grammarDiagnostics, blocked } = placedAt(compilation.grammarDiagnostics, compilation.surfacedCompilerAt, records, evaluated, allowDiagnostics);
	return { compilation: grammarDiagnostics === compilation.grammarDiagnostics ? compilation : { ...compilation, grammarDiagnostics }, blocked };
}

export interface DiagnosisToSurface {
	readonly grammarDiagnostics: readonly GrammarDiagnostic[];
	readonly blocked: readonly GrammarDiagnostic[];
	readonly assembled?: AssembledDiagnosis;
}

export function surfaceDiagnosis(diagnosis: DiagnosisToSurface, allowDiagnostics?: ReadonlySet<string>): SurfacedDiagnostics {
	const { assembled } = diagnosis;
	if (assembled === undefined) return diagnosis;
	const { evaluated, collected, surfacedCompilerAt } = assembled;
	if (!RECORDS.has(collected.nodeMap)) {
		try {
			carryingRecords({ grammar: evaluated.name, records: [] }, () => completeNodeMap(collected, evaluated.name));
		} catch (error) {
			if (!(error instanceof EmitHaltedError)) throw error;
			const refused = error.blocking as readonly GrammarDiagnostic[];
			return { grammarDiagnostics: [...diagnosis.grammarDiagnostics, ...refused], blocked: [...diagnosis.blocked, ...refused] };
		}
	}
	const records = surfacedRecordsOf(collected.nodeMap, collected.linked, evaluated);
	const placed = placedAt(diagnosis.grammarDiagnostics, surfacedCompilerAt, records, evaluated, allowDiagnostics);
	return { grammarDiagnostics: placed.grammarDiagnostics, blocked: [...diagnosis.blocked, ...placed.blocked] };
}
