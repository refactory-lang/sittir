import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { looseModule, type LooseModule } from '../../__tests__/helpers/loose-module.ts';
import { AssembledList, canonicalSeparatedListField, storageNodeOf, type AssembledNonterminal } from '../../compiler/model/node-map.ts';

const grammarOf = (item: string): { extras: string; supertypes: string; rules: string } => ({
	extras: '/\\s/',
	supertypes: '$._grouped, $._bagged',
	rules: [
		'source: ($) => repeat($.holder)',
		'holder: ($) => choice($.assigned, $.boxed)',
		"assigned: ($) => seq('=', $.items)",
		"boxed: ($) => seq('@', $.box)",
		`box: ($) => seq('(', ${item}, ')')`,
		`items: ($) => seq(${item}, repeat(seq(',', ${item})), optional(','))`,
		"group: ($) => seq('{', optional(field('held', $.items)), '}')",
		"bag: ($) => seq('<', optional($.items), '>')",
		"pair: ($) => seq($.word, ':', $.word)",
		'_grouped: ($) => choice($.pair, $.group)',
		'_bagged: ($) => choice($.pair, $.bag)',
		'word: () => /[a-z]+/'
	].join(', ')
});

const looseOf = async (item: string, { word, stamp = () => {} }: { readonly word?: string; readonly stamp?: (slot: AssembledNonterminal) => void } = {}): Promise<LooseModule> => {
	const raw = await evaluateTempGrammar({ ...grammarOf(item), ...(word === undefined ? {} : { word }) }, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const list = storageNodeOf(nodeMap.nodes.get('items')!);
	if (!(list instanceof AssembledList)) throw new Error(`items assembles as ${list.modelType}, not as a list`);
	stamp(canonicalSeparatedListField(list));
	return looseModule({ grammar: 'demo', nodeMap, generatedIdTables });
};

const DEFAULT_GROUP = '{ ...$.group, annotations: { default: true } }';
const word = (text: string) => ({ builder: 'buildWord', args: [text] });
const groupOf = (...items: readonly unknown[]) => ({ builder: 'buildGroup', args: [{ builder: 'buildItems', args: [{}, ...items] }] });

describe('an array given as one item of a list', () => {
	it('builds the list kind the grammar names the default', async () => {
		const { loose } = await looseOf(`choice($.word, ${DEFAULT_GROUP}, $.bag)`);
		expect(loose.coerceToItems!('a', ['b', 'c'])).toMatchObject({ builder: 'buildItems', args: [{}, word('a'), groupOf(word('b'), word('c'))] });
	}, 120_000);

	it('builds the only compound kind of the slot, whether or not it is named the default', async () => {
		const { loose } = await looseOf('choice($.word, $.group)');
		expect(loose.coerceToItems!('a', ['b'])).toMatchObject({ args: [{}, word('a'), groupOf(word('b'))] });
	}, 120_000);

	it('is refused where several compound kinds stand and none is the default', async () => {
		for (const item of ['choice($.word, $.group, $.bag)', 'choice($.word, $._grouped)']) {
			const { loose } = await looseOf(item);
			expect(() => loose.coerceToItems!('a', ['b', 'c']), item).toThrow(/Items\.items: takes /);
		}
	}, 240_000);

	it('is refused where no kind of the slot takes a list', async () => {
		const { loose } = await looseOf('choice($.word, $.pair)');
		expect(() => loose.coerceToItems!('a', ['b', 'c'])).toThrow(/Items\.items: takes /);
	}, 120_000);
});

describe('a text given as one item of a list', () => {
	it('is a fixed token where it spells one, and a word otherwise', async () => {
		const { loose, kinds } = await looseOf("choice($.word, '_', $.group)");
		expect(loose.coerceToItems!('_', 'a')).toMatchObject({ args: [{}, kinds.Underscore, word('a')] });
	}, 120_000);

	it('is checked against the words the slot refuses, and the refusal names the slot', async () => {
		const { loose } = await looseOf('choice($.word, $.pair)', { word: 'word', stamp: (slot) => void (slot.reservedWords = ['if']) });
		expect(loose.coerceToItems!('a')).toMatchObject({ args: [{}, word('a')] });
		expect(() => loose.coerceToItems!('if')).toThrow(/Items\.items: 'if' is a reserved word/);
	}, 120_000);
});

describe('an array given for a compound slot that ends a wrapper chain', () => {
	it('builds the list kind the grammar names the default', async () => {
		const { loose } = await looseOf(`choice($.word, ${DEFAULT_GROUP})`);
		expect(loose.coerceToBox!(['a', 'b'])).toMatchObject({ builder: 'buildBox', args: [groupOf(word('a'), word('b'))] });
	}, 120_000);

	it('is refused where several compound kinds stand and none is the default', async () => {
		const { loose } = await looseOf('choice($.word, $.group, $.bag)');
		expect(() => loose.coerceToBox!(['a', 'b'])).toThrow(/Box\.content: takes /);
	}, 120_000);
});
