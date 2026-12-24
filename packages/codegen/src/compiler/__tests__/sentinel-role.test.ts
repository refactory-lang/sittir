import { completeNodeMap } from '../compile.ts';
import { describe, expect, it } from 'vitest';
import { diagnosePredicted } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { renderAsEntryRecords } from '../../emitters/surface/diagnostics.ts';

const UPSTREAM = {
	extras: '/\\s/',
	externals: '$._here',
	rules: "source: ($) => repeat(choice($.word, $.pair)), pair: ($) => seq('(', optional($._here), $.word, ')')"
};

describe('a sentinel: an external the scanner never emits, read for where it is valid', () => {
	it('leaves no kind, reference or diagnostic in the model', async () => {
		const raw = await evaluateTempGrammar(UPSTREAM, "externals: ($, previous) => { role($._here, 'sentinel'); return previous; }");
		const collected = diagnosePredicted(raw);
		completeNodeMap(collected, raw.name);
		const found = [...collected.diagnostics, ...renderAsEntryRecords(collected.nodeMap, collected.linked, raw)];

		expect(raw.externalRoles?.get('_here')).toEqual({ role: 'sentinel' });
		expect(found.filter((d) => d.code === 'hidden-terminal-nonliteral' || d.code === 'render-as-entry-missing')).toEqual([]);
		expect(collected.linked.rules['_here']).toBeUndefined();
		expect(collected.nodeMap.nodes.has('_here')).toBe(false);
		expect(JSON.stringify(collected.linked.rules['pair'])).not.toContain('_here');
	}, 60_000);

	it('models nothing of content no parse reaches, and leaves it as written for enrich', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', externals: '$._never', rules: "source: ($) => repeat(choice($.word, $.operation)), operation: ($) => seq('!', $.word)" },
			"externals: ($, previous) => { role($._never, 'sentinel'); return previous; }, rules: { operation: ($) => seq(choice('!', seq(choice('++', '&&'), $._never)), optional(seq('?', $._never)), field('word', $.word)) }"
		);
		const collected = diagnosePredicted(raw);
		completeNodeMap(collected, raw.name);
		const linked = JSON.stringify(collected.linked.rules);

		expect([...(raw.layerDiagnostics ?? []), ...collected.diagnostics].map((d) => d.code).filter((code) => code === 'structured-choice-arm' || code === 'layer-not-enrich-fixpoint')).toEqual([]);
		expect(Object.keys(collected.linked.rules).filter((name) => name.includes('operation'))).toEqual(['operation']);
		expect(linked).not.toContain('++');
		expect(linked).not.toContain('&&');
		expect(linked).not.toContain('"?"');
		expect(linked).toContain('"!"');
	}, 60_000);

	it('keeps the empty match of a repetition that can repeat nothing', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', externals: '$._never', rules: "source: ($) => repeat(choice($.word, $.group)), group: ($) => seq('(', choice(repeat(seq('+', $._never)), '-'), ')')" },
			"externals: ($, previous) => { role($._never, 'sentinel'); return previous; }"
		);
		const linked = JSON.stringify(diagnosePredicted(raw).linked.rules['group']);

		expect(linked).not.toContain('"+"');
		expect(linked).toContain('"OPTIONAL"');
	}, 60_000);
});
