import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../../__tests__/helpers/temp-grammar.ts';

const UPSTREAM = "pair: ($) => prec(1, seq('(', $.word, ')')), ranked: ($) => prec(1, choice($.word, 'z'))";

const verdictOf = async (config: string, rule: string, bindings?: string): Promise<boolean | undefined> => {
	const raw = await evaluateTempGrammar({ extras: '', rules: UPSTREAM }, config, bindings === undefined ? {} : { bindings });
	return raw.regroupings?.[rule];
};

describe('the regrouping proof judges the evaluated rules, precedence included', () => {
	it('passes a redefinition that rebuilds upstream from its enriched members and keeps the precedence', async () => {
		const pair = "pair: reauthored('alias-shape', ($, previous) => prec(1, seq(...previous.content.members)))";
		expect(await verdictOf(`rules: { ${pair} }`, 'pair')).toBe(true);
	}, 60_000);

	it('passes a redefinition whose edit places a label over the enriched field', async () => {
		const pair = "pair: reauthored('alias-shape', ($, previous) => prec(1, seq(...previous.content.members)))";
		expect(await verdictOf(`rules: { ${pair} }, edits: { pair: { '1': field('inner') } }`, 'pair')).toBe(true);
	}, 60_000);

	it('passes a regrouping into a hidden helper under the same precedence', async () => {
		const rules = "pair: reauthored('alias-shape', ($) => prec(1, seq('(', $._inner))), _inner: ($) => seq($.word, ')')";
		expect(await verdictOf(`rules: { ${rules} }`, 'pair')).toBe(true);
	}, 60_000);

	it('passes arms reordered under the same precedence', async () => {
		expect(await verdictOf("rules: { ranked: reauthored('alias-shape', ($) => prec(1, choice('z', $.word))) }", 'ranked')).toBe(true);
	}, 60_000);

	it('fails a dropped precedence', async () => {
		expect(await verdictOf("rules: { pair: reauthored('alias-shape', ($, previous) => previous.content) }", 'pair')).toBe(false);
	}, 60_000);

	it('fails a precedence moved onto the arms', async () => {
		expect(await verdictOf("rules: { ranked: reauthored('alias-shape', ($) => choice(prec(1, $.word), prec(1, 'z'))) }", 'ranked')).toBe(false);
	}, 60_000);

	it('fails a changed precedence value', async () => {
		expect(await verdictOf("rules: { ranked: reauthored('alias-shape', ($) => prec(2, choice($.word, 'z'))) }", 'ranked')).toBe(false);
	}, 60_000);
});
