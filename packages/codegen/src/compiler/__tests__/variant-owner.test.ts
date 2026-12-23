import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';

const ownersOf = async (rules: string, config: string, kinds: readonly string[]): Promise<Record<string, string | undefined>> => {
	const { nodeMap } = assemblePredicted(await evaluateTempGrammar({ extras: '', rules }, config));
	return Object.fromEntries(
		kinds.map((kind) => {
			const node = nodeMap.nodes.get(kind);
			if (node === undefined) throw new Error(`no node for '${kind}'`);
			return [kind, node.variantOf];
		})
	);
};

const FUNCTION_TYPE = "source: ($) => repeat(choice($.function_type, $.bound)), function_type: ($) => choice(seq('trait', field('name', $.word)), seq('fn', field('name', $.word)))";
const FORMS = "function_type: { 0: variant('trait_form'), 1: variant('fn_form') }";

describe('the kind a variant is a form of', () => {
	it('stays when another rule names the minted variant', async () => {
		const owners = await ownersOf(`${FUNCTION_TYPE}, bound: ($) => seq('<', $.word, '>')`, `rules: { bound: ($) => seq('<', $.function_type_trait_form, '>') }, edits: { ${FORMS} }`, [
			'function_type_trait_form',
			'function_type_fn_form'
		]);
		expect(owners).toEqual({ function_type_trait_form: 'function_type', function_type_fn_form: 'function_type' });
	}, 60_000);

	it("stays when the other rule is a hidden choice, which labels the variant as its own arm", async () => {
		const owners = await ownersOf(
			`${FUNCTION_TYPE}, bound: ($) => seq('<', $.word, '>')`,
			`rules: { bound: ($) => seq('<', field('item', $._bound_item), '>'), _bound_item: ($) => choice($.word, $.function_type_trait_form) }, edits: { ${FORMS} }`,
			['function_type_trait_form', 'function_type_fn_form', 'word']
		);
		expect(owners).toEqual({ function_type_trait_form: 'function_type', function_type_fn_form: 'function_type', word: undefined });
	}, 60_000);

	it('is none for a kind the grammar declares and several rules name', async () => {
		const owners = await ownersOf(
			"source: ($) => repeat(choice($.outer, $.other)), outer: ($) => seq('(', field('item', $._item), ')'), _item: ($) => choice($.one, $.two), one: ($) => seq('1', $.word), two: ($) => seq('2', $.word), other: ($) => seq('[', $.two, ']')",
			'',
			['one', 'two']
		);
		expect(owners).toEqual({ one: '_item', two: undefined });
	}, 60_000);

	it('is none for a kind two rules mint as a variant of each', async () => {
		const owners = await ownersOf(
			"source: ($) => repeat(choice($.pair, $.pair_left)), pair: ($) => choice(seq('a', field('name', $.word)), seq('b', field('name', $.word))), pair_left: ($) => choice(seq('a', field('name', $.word)), seq('c', field('name', $.word)))",
			"edits: { pair: { 0: variant('left_arm'), 1: variant('right') }, pair_left: { 0: variant('arm'), 1: variant('last') } }",
			['pair_left_arm', 'pair_right', 'pair_left_last']
		);
		expect(owners).toEqual({ pair_left_arm: undefined, pair_right: 'pair', pair_left_last: 'pair_left' });
	}, 60_000);
});
