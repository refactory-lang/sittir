import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { diagnosePredicted } from '../../__tests__/helpers/linked.ts';
import { completeNodeMap } from '../../compiler/compile.ts';
import { renderAsEntryRecords } from '../../emitters/surface/diagnostics.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import { diagnoseEvaluationStages } from '../../compiler/stage.ts';
import { diagnoseRuleCauses } from '../../compiler/diagnostics/rule-causes.ts';
import { unexpectableExpectEntries } from '../../compiler/diagnostics/grammar-diagnostics.ts';

interface Ref {
	readonly aliasedAs: string | undefined;
}

function referencesTo(rule: unknown, external: string): Ref[] {
	const out: Ref[] = [];
	const visit = (node: unknown, aliasedAs: string | undefined): void => {
		if (node === null || typeof node !== 'object') return;
		const walked = node as { type?: string; name?: string; value?: string; content?: unknown; members?: unknown[] };
		if (walked.type === 'SYMBOL' && walked.name === external) out.push({ aliasedAs });
		const next = walked.type === 'ALIAS' ? walked.value : undefined;
		if (walked.content !== undefined) visit(walked.content, next);
		for (const member of walked.members ?? []) visit(member, undefined);
	};
	visit(rule, undefined);
	return out;
}

const UPSTREAM = {
	extras: '/\\s/',
	externals: '$._marker',
	rules: 'item: ($) => seq($.word, $._marker), other: ($) => seq("x", $._marker), source2: ($) => repeat(choice($.item, $.other))'
};

const UPSTREAM_ALIASING = {
	...UPSTREAM,
	rules: 'item: ($) => seq($.word, alias($._marker, $.mark)), other: ($) => seq("x", $._marker), source2: ($) => repeat(choice($.item, $.other))'
};

function builtDiagnostics(raw: RawGrammar) {
	const collected = diagnosePredicted(raw);
	completeNodeMap(collected, raw.name);
	return [...collected.diagnostics, ...renderAsEntryRecords(collected.nodeMap, collected.linked, raw)];
}

async function diagnosticsOf(upstream: typeof UPSTREAM, config: string) {
	const raw = await evaluateTempGrammar(upstream, config);
	const stages = raw.stages === undefined ? undefined : diagnoseEvaluationStages(raw.stages);
	return { raw, diagnostics: diagnoseRuleCauses({ grammar: 'demo', raw, enriched: stages?.enriched }) };
}

describe('a hidden external with a renderAs body', () => {
	it('is aliased visible at every use, named by the key without its underscores', async () => {
		const { raw } = await diagnosticsOf(UPSTREAM, "renderAs: ($) => ({ _marker: string('m') })");
		expect(raw.visibleAs).toMatchObject({ _marker: 'marker' });
		expect(referencesTo(raw.rules.item, '_marker')).toEqual([{ aliasedAs: 'marker' }]);
		expect(referencesTo(raw.rules.other, '_marker')).toEqual([{ aliasedAs: 'marker' }]);
	}, 60_000);

	it('takes the name its entry gives with alias(body, $.name)', async () => {
		const { raw } = await diagnosticsOf(UPSTREAM, "renderAs: ($) => ({ _marker: alias(string('m'), $.mark) })");
		expect(raw.visibleAs).toMatchObject({ _marker: 'mark' });
		expect(referencesTo(raw.rules.other, '_marker')).toEqual([{ aliasedAs: 'mark' }]);
		expect(raw.renderAs?._marker).toMatchObject({ type: 'STRING', value: 'm' });
	}, 60_000);

	it('keeps upstream\'s sites and leaves its bare uses bare when upstream aliases it somewhere', async () => {
		const { raw } = await diagnosticsOf(UPSTREAM_ALIASING, "renderAs: ($) => ({ _marker: string('m') })");
		expect(raw.visibleAs?._marker).toBeUndefined();
		expect(referencesTo(raw.rules.item, '_marker')).toEqual([{ aliasedAs: 'mark' }]);
		expect(referencesTo(raw.rules.other, '_marker')).toEqual([{ aliasedAs: undefined }]);
	}, 60_000);
});

describe('an external a grammar layer appends, which its scanner emits, with a renderAs body', () => {
	const appending = "externals: ($, previous) => [...(previous ?? []), $._layer_marker], rules: { other: ($) => seq('x', $._marker, $._layer_marker) }";
	const appended = `${appending}, renderAs: ($) => ({ _marker: string('m'), _layer_marker: string('\\n') })`;

	it('is declared and shown as an upstream external is: not refused as render-only, and aliased visible at every use', async () => {
		const { raw, diagnostics } = await diagnosticsOf(UPSTREAM, appended);
		expect(diagnostics.filter((d) => d.code === 'render-only-not-external')).toEqual([]);
		expect(raw.visibleAs).toMatchObject({ _layer_marker: 'layer_marker' });
		expect(referencesTo(raw.rules.other, '_layer_marker')).toEqual([{ aliasedAs: 'layer_marker' }]);
		expect(builtDiagnostics(raw).filter((d) => d.ownerKind === '_layer_marker' || d.ownerKind === 'other')).toEqual([]);
	}, 60_000);

	it('stays hidden and bare without a renderAs entry, and the bare use proposes the entry', async () => {
		const { raw } = await diagnosticsOf(UPSTREAM, `${appending}, renderAs: ($) => ({ _marker: string('m') })`);
		expect(raw.visibleAs?._layer_marker).toBeUndefined();
		expect(referencesTo(raw.rules.other, '_layer_marker')).toEqual([{ aliasedAs: undefined }]);
		const found = builtDiagnostics(raw).filter((d) => d.code === 'hidden-terminal-nonliteral');
		expect(found).toMatchObject([{ canProceed: false, ownerKind: 'other' }]);
		expect(found[0]?.proposal).toContain('renderAs: (_$) => ({ _layer_marker: string(');
	}, 60_000);

	it('is refused when an authored rule aliases it outside renderAs', async () => {
		const { diagnostics } = await diagnosticsOf(UPSTREAM, "externals: ($, previous) => [...(previous ?? []), $._layer_marker], rules: { other: ($) => seq('x', alias($._layer_marker, $.mark3)) }");
		expect(diagnostics.filter((d) => d.code === 'external-alias-outside-render-as')).toMatchObject([{ canProceed: false, ownerKind: '_layer_marker' }]);
	}, 60_000);
});

describe('an authored alias of an external outside renderAs', () => {
	const authored = 'rules: { extra: ($) => seq("y", alias($._marker, $.mark2)) }';

	it('blocks with external-alias-outside-render-as, naming the rule and the renderAs form', async () => {
		const { diagnostics } = await diagnosticsOf(UPSTREAM, authored);
		const found = diagnostics.filter((d) => d.code === 'external-alias-outside-render-as');
		expect(found).toHaveLength(1);
		expect(found[0]).toMatchObject({ canProceed: false, ownerKind: '_marker' });
		expect(found[0]?.message).toContain("rules: 'extra'");
		expect(found[0]?.message).toContain('alias(body, $.mark2)');
	}, 60_000);

	it('exempts an alias that copies an upstream site exactly', async () => {
		const { diagnostics } = await diagnosticsOf(UPSTREAM_ALIASING, 'rules: { extra: ($) => seq("y", alias($._marker, $.mark)) }');
		expect(diagnostics.filter((d) => d.code === 'external-alias-outside-render-as')).toEqual([]);
	}, 60_000);

	it('is unexpectable', () => {
		expect(unexpectableExpectEntries('demo', { 'external-alias-outside-render-as': ['_marker'] })).toHaveLength(1);
	});
});

describe('a prec-wrapped alias of an external', () => {
	const UPSTREAM_PREC = {
		...UPSTREAM,
		rules: 'item: ($) => seq($.word, alias(prec(1, $._marker), $.mark)), other: ($) => seq("x", $._marker), source2: ($) => repeat(choice($.item, $.other))'
	};

	it('is an authored alias outside renderAs', async () => {
		const { diagnostics } = await diagnosticsOf(UPSTREAM, 'rules: { extra: ($) => seq("y", alias(prec(1, $._marker), $.mark2)) }');
		expect(diagnostics.filter((d) => d.code === 'external-alias-outside-render-as')).toMatchObject([{ canProceed: false, ownerKind: '_marker' }]);
	}, 60_000);

	it('counts as an upstream site: the external stays out of visibleAs and the copy is exempt', async () => {
		const { raw, diagnostics } = await diagnosticsOf(UPSTREAM_PREC, "renderAs: ($) => ({ _marker: string('m') }), rules: { extra: ($) => seq('y', alias(prec(1, $._marker), $.mark)) }");
		expect(raw.visibleAs?._marker).toBeUndefined();
		expect(diagnostics.filter((d) => d.code === 'external-alias-outside-render-as')).toEqual([]);
	}, 60_000);
});

describe('an entry alias that names nothing', () => {
	it('is refused when it is a string', async () => {
		const { diagnostics } = await diagnosticsOf(UPSTREAM, "renderAs: ($) => ({ _marker: alias(string('m'), 'mark') })");
		expect(diagnostics.filter((d) => d.code === 'render-as-alias-invalid')).toMatchObject([{ canProceed: false, ownerKind: '_marker' }]);
	}, 60_000);

	it('is refused on an external upstream already aliases', async () => {
		const { diagnostics } = await diagnosticsOf(UPSTREAM_ALIASING, "renderAs: ($) => ({ _marker: alias(string('m'), $.mark) })");
		const found = diagnostics.filter((d) => d.code === 'render-as-alias-invalid');
		expect(found).toMatchObject([{ canProceed: false, ownerKind: '_marker' }]);
		expect(found[0]?.message).toContain('already aliased by the upstream grammar');
	}, 60_000);

	it('is unexpectable', () => {
		expect(unexpectableExpectEntries('demo', { 'render-as-alias-invalid': ['_marker'] })).toHaveLength(1);
	});
});
