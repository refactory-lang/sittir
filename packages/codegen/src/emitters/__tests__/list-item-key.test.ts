import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { hydrateSlotRefs } from '../../compiler/assemble.ts';

const LIST = "seq(field('items', $.pair), repeat(seq(',', field('items', $.pair))), optional(','))";

const coercers = async (pair: string, items = LIST): Promise<string> => {
	const raw = await evaluateTempGrammar(
		{ extras: '/\\s/', rules: `source: ($) => seq('[', $.items, ']'), items: ($) => ${items}, pair: ($) => ${pair}, word: () => /[a-z]+/` },
		'rules: {}'
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	hydrateSlotRefs(nodeMap);
	return emitFrom({ grammar: 'demo', nodeMap, generatedIdTables } as never);
};

const pairOf = (key: string): string => `seq('<', field('${key}', $.word), '=', field('value', $.word), '>')`;

describe('a list whose only item kind has a config', () => {
	it('is generated when the two configs share no key', async () => {
		expect(await coercers(pairOf('name'))).toContain('export function coerceToItems');
	});

	it.each([
		['the list slot', 'items'],
		['an option of the list', 'delimiter']
	])('is refused when the item has a key named as %s', async (_what, key) => {
		await expect(coercers(pairOf(key))).rejects.toThrow(`items: the one item kind with a config, 'pair', has a key '${key}', which is the list's own; a config with that key could be the list or one item`);
	});

	it('is generated when it holds its own kind: alone a config is the list, among others an item', async () => {
		expect(await coercers(pairOf('name'), "seq('(', field('items', choice($.word, $.items)), repeat(seq(',', field('items', choice($.word, $.items)))), ')')")).toContain('export function coerceToItems');
	});
});
