import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { hydrateSlotRefs } from '../../compiler/assemble.ts';

const LIST = "seq(field('items', $.pair), repeat(seq(',', field('items', $.pair))), optional(','))";

const coercers = async (pair: string, items = LIST, config = 'rules: {}'): Promise<string> => {
	const raw = await evaluateTempGrammar(
		{ extras: '/\\s/', rules: `source: ($) => seq('[', $.items, ']'), items: ($) => ${items}, pair: ($) => ${pair}, mark: ($) => seq('!', field('name', $.word), '?', field('value', $.word)), word: () => /[a-z]+/` },
		config
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	hydrateSlotRefs(nodeMap);
	return emitFrom({ grammar: 'demo', nodeMap, generatedIdTables } as never);
};

const pairOf = (key: string): string => `seq('<', field('${key}', $.word), '=', field('value', $.word), '>')`;

const shared = (key: string): string =>
	`items: an item may be given as a config of 'pair' without a tag, and 'pair' has a key '${key}', which is the list's own; a config with that key could be the list or one item`;

describe('a list whose only item kind has a config', () => {
	it('is generated when the two configs share no key', async () => {
		expect(await coercers(pairOf('name'))).toContain('export function coerceToItems');
	});

	it.each([
		['the list slot', 'items'],
		['an option of the list', 'delimiter']
	])('is refused when the item has a key named as %s', async (_what, key) => {
		await expect(coercers(pairOf(key))).rejects.toThrow(shared(key));
	});

	it('is generated when it holds its own kind: alone a config is the list, among others an item', async () => {
		expect(await coercers(pairOf('name'), "seq('(', field('items', choice($.word, $.items)), repeat(seq(',', field('items', choice($.word, $.items)))), ')')")).toContain('export function coerceToItems');
	});
});

describe('a list of several item kinds, one of them a group, which a config without a tag builds', () => {
	const ITEM = "field('items', choice($.pair, $.mark))";
	const SEVERAL = `seq(${ITEM}, repeat(seq(',', ${ITEM})), optional(','))`;
	const PLAIN = `seq(${ITEM}, repeat(seq(',', ${ITEM})))`;
	const GROUP = "edits: { pair: { '.': group() } }";

	it('is generated when the group shares no key with the list', async () => {
		expect(await coercers(pairOf('name'), SEVERAL, GROUP)).toContain('export function coerceToItems');
	});

	it.each([
		['the list slot', 'items'],
		['an option of the list', 'delimiter']
	])('is refused when the group has a key named as %s', async (_what, key) => {
		await expect(coercers(pairOf(key), SEVERAL, GROUP)).rejects.toThrow(shared(key));
	});

	it('is refused for the group of a list that holds its own kind as well', async () => {
		const own = ITEM.replace('choice(', 'choice($.items, ');
		await expect(coercers(pairOf('items'), `seq('(', ${own}, repeat(seq(',', ${own})), ')')`, GROUP)).rejects.toThrow(shared('items'));
	});

	it('is generated when the list has no such option', async () => {
		expect(await coercers(pairOf('delimiter'), PLAIN, GROUP)).toContain('export function coerceToItems');
	});

	it('is generated when the item is no group, since its config needs a tag', async () => {
		expect(await coercers(pairOf('delimiter'), SEVERAL)).toContain('export function coerceToItems');
	});
});
