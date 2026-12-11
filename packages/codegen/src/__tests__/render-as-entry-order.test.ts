import { describe, expect, it } from 'vitest';
import { completeNodeMap, diagnoseGrammar, type Compilation } from '../compiler/compile.ts';
import { surfaceCompilation, surfaceDiagnosis } from '../emitters/surface/diagnostics.ts';
import { deriveSurface } from '../emitters/surface/surface.ts';
import { evaluateTempGrammar } from './helpers/temp-grammar.ts';
import { grammarPackage } from '../grammars.ts';
import { predictedIdTablesOf } from '../dsl/symbol-table.ts';
import type { GrammarDiagnostic } from '../types/diagnostics.ts';

const UPSTREAM = {
	extras: '/\\s/',
	externals: '$.tok_open, $.tok_close',
	rules: 'source: ($) => repeat(choice($.word, $.group)), group: ($) => seq($.tok_open, $.word, $.tok_close)'
};

const TAIL: GrammarDiagnostic = { scope: 'grammar', code: 'groups-config-invalid', severity: 'error', grammar: 'demo', message: 'tail', canProceed: false };

async function compilationOf(config: string): Promise<Compilation> {
	const evaluated = await evaluateTempGrammar(UPSTREAM, config);
	const diagnosis = diagnoseGrammar({ grammar: 'demo', evaluated, generatedIdTables: predictedIdTablesOf(evaluated), allowDiagnostics: new Set(['indent-undeclared']) });
	if (!diagnosis.passed) throw new Error(`blocked: ${diagnosis.blocked.map((d) => d.code).join(', ')}`);
	completeNodeMap(diagnosis.assembled.collected, 'demo');
	const { raw, linked, normalized, nodeMap, compilerDiagnostics, slotGroupingDiagnostics } = diagnosis.assembled.collected;
	return {
		grammar: 'demo',
		package: grammarPackage('rust'),
		generatedIdTables: linked.generatedIdTables,
		evaluated,
		raw,
		linked,
		normalized,
		nodeMap,
		diagnostics: compilerDiagnostics,
		slotGroupingDiagnostics,
		grammarDiagnostics: [...diagnosis.grammarDiagnostics, TAIL],
		surfacedCompilerAt: diagnosis.assembled.surfacedCompilerAt,
		diagnosticRecords: diagnosis.diagnosticRecords
	};
}

describe('the render-as-entry records', () => {
	it('stay clear of the compile gate and arrive after the surface is derived', async () => {
		const compilation = await compilationOf('');
		expect(compilation.grammarDiagnostics.some((d) => d.code === 'render-as-entry-missing')).toBe(false);
		const { compilation: surfaced, blocked } = surfaceCompilation(compilation);
		expect(blocked.map((d) => d.ownerKind).sort()).toEqual(['tok_close', 'tok_open']);
		expect(blocked.every((d) => d.canProceed === false)).toBe(true);
		expect(surfaced.grammarDiagnostics.filter((d) => d.code === 'render-as-entry-missing')).toEqual(blocked);
	}, 60_000);

	it('sit where the compile-time term sat: before the surfaced compiler records', async () => {
		const compilation = await compilationOf('');
		const { compilation: surfaced } = surfaceCompilation(compilation);
		const records = surfaced.grammarDiagnostics;
		const first = records.findIndex((d) => d.code === 'render-as-entry-missing');
		expect(first).toBe(compilation.surfacedCompilerAt);
		expect(records.slice(0, first)).toEqual(compilation.grammarDiagnostics.slice(0, first));
		expect(records.slice(first + 2)).toEqual(compilation.grammarDiagnostics.slice(first));
		expect(records.at(-1)).toBe(TAIL);
	}, 60_000);

	it('meet an expectation of their code, which is not stale', async () => {
		const compilation = await compilationOf("expectDiagnostics: { 'render-as-entry-missing': ['tok_open', 'tok_close'] }");
		const { compilation: surfaced, blocked } = surfaceCompilation(compilation);
		expect(blocked).toEqual([]);
		expect(surfaced.grammarDiagnostics.filter((d) => d.code === 'render-as-entry-missing')).toHaveLength(2);
		expect(surfaced.grammarDiagnostics.some((d) => d.code === 'expect-diagnostics-stale')).toBe(false);
	}, 60_000);

	it('leave an expectation of a code nothing raises stale', async () => {
		const compilation = await compilationOf("expectDiagnostics: { 'render-as-entry-missing': ['tok_open', 'tok_close', 'word'] }");
		const { compilation: surfaced, blocked } = surfaceCompilation(compilation);
		expect(blocked.map((d) => [d.code, d.ownerKind])).toEqual([['expect-diagnostics-stale', 'word']]);
		expect(surfaced.grammarDiagnostics.at(-1)).toMatchObject({ code: 'expect-diagnostics-stale', ownerKind: 'word' });
	}, 60_000);

	it('are allowed by their code, which leaves them in the list and unblocking', async () => {
		const compilation = await compilationOf('');
		const { compilation: surfaced, blocked } = surfaceCompilation(compilation, new Set(['render-as-entry-missing']));
		expect(blocked).toEqual([]);
		expect(surfaced.grammarDiagnostics.filter((d) => d.code === 'render-as-entry-missing')).toHaveLength(2);
	}, 60_000);

	it('block again when the same compilation is surfaced a second time', async () => {
		const compilation = await compilationOf('');
		const first = surfaceCompilation(compilation);
		const again = surfaceCompilation(compilation);
		const fromCopy = surfaceCompilation(first.compilation);
		expect(again.blocked).toEqual(first.blocked);
		expect(fromCopy.blocked).toEqual(first.blocked);
		expect(again.compilation.grammarDiagnostics).toEqual(first.compilation.grammarDiagnostics);
		expect(fromCopy.compilation.grammarDiagnostics).toEqual(first.compilation.grammarDiagnostics);
	}, 60_000);

	it('block when the surface was derived elsewhere first', async () => {
		const compilation = await compilationOf('');
		deriveSurface({ nodeMap: compilation.nodeMap, generatedIdTables: compilation.generatedIdTables });
		expect(surfaceCompilation(compilation).blocked.map((d) => d.ownerKind).sort()).toEqual(['tok_close', 'tok_open']);
		expect(surfaceCompilation(compilation, new Set(['render-as-entry-missing'])).blocked).toEqual([]);
	}, 60_000);

	it('are collected from the assembled model when a compiler diagnostic already blocks', async () => {
		const evaluated = await evaluateTempGrammar(UPSTREAM, '');
		const diagnosis = diagnoseGrammar({ grammar: 'demo', evaluated, generatedIdTables: predictedIdTablesOf(evaluated) });
		if (diagnosis.passed) throw new Error('expected the compile gate to block');
		expect(diagnosis.blocked.map((d) => d.code)).toEqual(['indent-undeclared']);
		const surfaced = surfaceDiagnosis(diagnosis);
		expect(surfaced.blocked.map((d) => d.code)).toEqual(['indent-undeclared', 'render-as-entry-missing', 'render-as-entry-missing']);
		const codes = surfaced.grammarDiagnostics.map((d) => d.code);
		expect(codes.filter((c) => c === 'render-as-entry-missing')).toHaveLength(2);
		expect(codes.indexOf('render-as-entry-missing')).toBe(diagnosis.assembled!.surfacedCompilerAt);
	}, 60_000);

	it('are silent once every token has a renderAs entry', async () => {
		const compilation = await compilationOf("renderAs: (_$) => ({ tok_open: token.immediate('<'), tok_close: token.immediate('>') })");
		const { compilation: surfaced, blocked } = surfaceCompilation(compilation);
		expect(blocked).toEqual([]);
		expect(surfaced.grammarDiagnostics).toEqual(compilation.grammarDiagnostics);
	}, 60_000);
});
