import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../../__tests__/helpers/temp-grammar.ts';
import { unverifiedRuleNames } from '../rule-causes.ts';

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

describe('the regrouping proof reads a label as its content only where an edit or enrich placed it', () => {
	const PLAIN = "plain: ($) => seq('(', $.word, ')'), k: () => 'x'";
	const judged = async (config: string, rule: string, bindings?: string) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: PLAIN }, config, bindings === undefined ? {} : { bindings });
		return { verdict: raw.regroupings?.[rule], unverified: unverifiedRuleNames(raw).includes(rule) };
	};

	it('does not certify a hand-written label an identity edit returns', async () => {
		const k = "k: reauthored('alias-shape', ($) => field('hand', 'x'))";
		expect(await judged(`rules: { ${k} }`, 'k')).toEqual({ verdict: false, unverified: true });
		expect(await judged(`rules: { ${k} }, edits: { k: { '.': ($, member) => member } }`, 'k')).toEqual({ verdict: false, unverified: true });
	}, 60_000);

	it('does not read through an enrich field spread onto other content', async () => {
		const plain = "plain: reauthored('alias-shape', ($, previous) => seq({ ...previous.members[1], content: { type: 'STRING', value: '(' } }, $.word, ')'))";
		expect(await judged(`rules: { ${plain} }`, 'plain')).toEqual({ verdict: false, unverified: true });
	}, 60_000);

	it('does not read through an enrich field renamed in place', async () => {
		const plain = "plain: reauthored('alias-shape', ($, previous) => { const word = previous.members[1]; word.name = 'hand'; return seq('(', word, ')'); })";
		expect((await judged(`rules: { ${plain} }`, 'plain')).verdict).toBe(false);
	}, 60_000);

	it('reads through a field a replacing function returns, as through the field written directly', async () => {
		const plain = "plain: reauthored('alias-shape', ($, previous) => seq(...previous.members))";
		expect((await judged(`rules: { ${plain} }, edits: { plain: { '1': () => field('inner') } }`, 'plain')).verdict).toBe(true);
	}, 60_000);

	it('keeps a variant an edit placed when a later layer renames it', async () => {
		const plain = "plain: reauthored('alias-shape', ($, previous) => seq(...previous.members))";
		const config = `rules: { ${plain} }, edits: { plain: { '.': variant('v') } }`;
		expect((await judged(config, 'plain')).verdict).toBe(true);
		expect((await judged(config, 'plain', "edits: { plain_v: { '.': rename('renamed') } }")).verdict).toBe(true);
	}, 60_000);
});
