import { describe, expect, it } from 'vitest';
import { diagnoseEvaluationStages } from '../../stage.ts';
import { diagnoseRuleCauses } from '../rule-causes.ts';
import { evaluateTempGrammar } from '../../../__tests__/helpers/temp-grammar.ts';

const UPSTREAM = {
	extras: '/\\s/',
	word: 'word',
	rules: "let_declaration: ($) => seq('let', $.word, ';'), function_item: ($) => seq('fn', $.word, ';')"
};

const WITNESS = "{ text: 'let fn;', form: ['let', 'fn', ';'], kind: 'let_declaration', production: 'a keyword is no identifier' }";

async function verdictsOf(config: string): Promise<string[]> {
	const raw = await evaluateTempGrammar(UPSTREAM, config);
	const stages = raw.stages === undefined ? undefined : diagnoseEvaluationStages(raw.stages);
	return diagnoseRuleCauses({ grammar: 'demo', raw, enriched: stages?.enriched, upstream: raw.stages?.raw.grammar, authored: raw })
		.filter((d) => d.message.startsWith('reserved:'))
		.map((d) => `${d.code}:${d.ownerKind}`);
}

describe('a reserved set the grammar declares', () => {
	it('is refused when its list carries no cause', async () => {
		expect(await verdictsOf("reserved: { global: () => ['fn', 'let'] }")).toEqual(['rule-cause-missing:global']);
	}, 60_000);

	it('verifies when its witness is a form upstream reads and the set refuses', async () => {
		expect(await verdictsOf(`reserved: { global: reauthored('accepts-invalid-syntax', [${WITNESS}], () => ['fn', 'let']) }`)).toEqual([]);
	}, 60_000);

	it('is a mismatch when the set does not hold the word its witness spells', async () => {
		expect(await verdictsOf(`reserved: { global: reauthored('accepts-invalid-syntax', [${WITNESS}], () => ['let']) }`)).toEqual([
			'rule-cause-mismatch:global'
		]);
	}, 60_000);
});
