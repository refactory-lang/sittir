import { expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { itemSlotAt, nodePlacementsAt, placedSlotOf, wordsHeldAt } from '../../compiler/model/from.ts';
import { aloneInArray } from '../../compiler/model/held-lists.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { storageNodeOf } from '../../compiler/model/node-map.ts';
import { placedIn, placedItems, placerAt, placerTexts } from '../place.ts';

const UPSTREAM = {
	extras: '/\\s/',
	supertypes: '$._statement, $._expression',
	rules: [
		'source: ($) => repeat($.loop)',
		"loop: ($) => seq('loop', field('body', $._statement), field('name', $.word), optional(field('pace', $.pace)), optional(field('gate', $.gate)), optional(field('label', $.label)))",
		"label: ($) => seq(field('title', $.quoted), optional(field('gate', $.gate)))",
		"quoted: ($) => seq('<', field('text', $.word), '>')",
		"gate: ($) => seq(field('state', choice('open', 'shut')), '{', optional(field('note', $.word)), '}')",
		"pace: ($) => seq('[', choice('fast', $.word), ']')",
		'_statement: ($) => choice($.expression_statement, $.block, $.jump)',
		"jump: ($) => seq('jump', field('target', $.word), field('count', $.digits))",
		"expression_statement: ($) => seq($._expression, ';')",
		"block: ($) => seq('{', repeat($._statement), '}')",
		'_expression: ($) => choice($.word, $.call)',
		"call: ($) => seq(field('callee', $.word), field('arguments', $.arguments))",
		"arguments: ($) => seq('(', optional($.argument_list), ')')",
		"argument_list: ($) => seq($._expression, repeat(seq(',', $._expression)))",
		'digits: () => /[0-9]+/',
		'word: () => /[a-z]+/'
	].join(', ')
};

async function demo() {
	const raw = await evaluateTempGrammar(UPSTREAM, "edits: { _statement: { '(expression_statement)': arm.default } }");
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const slotAt = (kind: string, name: string) => storageNodeOf(nodeMap.nodes.get(kind)!).slots.find((slot) => slot.name === name)!;
	return { nodeMap, slotAt, functions: placerTexts(nodeMap, collectKindEntries(nodeMap, generatedIdTables)) };
}

it('puts a node into the one kind of the slot that takes it, by its kind id, and gives back any other value', async () => {
	const { nodeMap, slotAt, functions } = await demo();
	const body = slotAt('loop', 'body');
	expect(nodePlacementsAt(body, nodeMap)).toEqual([
		{ kind: 'word', taker: 'expression_statement' },
		{ kind: 'call', taker: 'expression_statement' }
	]);
	expect(functions.get(placerAt(body, nodeMap)!)).toBe(
		[
			`export function ${placerAt(body, nodeMap)}<T>(value: T): T {`,
			'  switch (typeof value === "number" ? value : (value as { readonly $type?: unknown } | null | undefined)?.$type) {',
			'    case TSKindId.Word:',
			'    case TSKindId.Call:',
			'      return (recordBuilders<{ readonly buildExpressionStatement: typeof buildExpressionStatement }>()?.buildExpressionStatement ?? buildExpressionStatement)(value as never) as T;',
			'    default:',
			'      return value;',
			'  }',
			'}'
		].join('\n')
	);
});

it('puts a word that a slot\'s only kind holds as fixed text into that kind, by its kind id', async () => {
	const { nodeMap, slotAt, functions } = await demo();
	const pace = slotAt('loop', 'pace');
	const words = wordsHeldAt(placedSlotOf('pace', nodeMap)!);
	expect(words).toHaveLength(1);
	expect(nodePlacementsAt(pace, nodeMap)).toEqual([
		{ kind: 'word', taker: 'pace' },
		{ kind: words[0], taker: 'pace' }
	]);
	expect(functions.get(placerAt(pace, nodeMap)!)).toMatch(/case TSKindId\.Fast\w*:/);
});

it('puts neither a word nor a node into a kind that would add text of its own to it', async () => {
	const { nodeMap, slotAt } = await demo();
	const gate = slotAt('loop', 'gate');
	expect(wordsHeldAt(slotAt('gate', 'state'))).toHaveLength(2);
	expect(placedSlotOf('gate', nodeMap)).toBeUndefined();
	expect(nodePlacementsAt(gate, nodeMap)).toEqual([]);
	expect(placerAt(gate, nodeMap)).toBeUndefined();
});

it('puts a node through a kind that adds no text into the one kind its content slot holds', async () => {
	const { nodeMap, slotAt, functions } = await demo();
	const label = slotAt('loop', 'label');
	expect(nodePlacementsAt(label, nodeMap)).toEqual([
		{ kind: 'word', taker: 'label' },
		{ kind: 'quoted', taker: 'label' }
	]);
	expect(functions.get(placerAt(label, nodeMap)!)).toContain(`({ title: ${placerAt(slotAt('label', 'title'), nodeMap)}(value) } as never) as T;`);
});

it('writes one function for slots that take the same nodes, and none for a slot that takes its own kinds alone', async () => {
	const { nodeMap, slotAt, functions } = await demo();
	const [body, statements, name] = [slotAt('loop', 'body'), storageNodeOf(nodeMap.nodes.get('block')!).slots[0]!, slotAt('loop', 'name')];
	expect(placerAt(statements, nodeMap)).toBe(placerAt(body, nodeMap));
	expect(placedItems(statements, 'items', nodeMap)).toBe(`placeEach(items, ${placerAt(body, nodeMap)})`);
	expect(placedItems(statements, 'items', nodeMap, 'RAW.')).toBe(`RAW.placeEach(items, RAW.${placerAt(body, nodeMap)})`);
	expect(placedIn(body, 'value', nodeMap, 'RAW.')).toBe(`RAW.${placerAt(body, nodeMap)}(value)`);
	expect(placerAt(name, nodeMap)).toBeUndefined();
	expect(placedItems(name, 'items', nodeMap)).toBe('items');
	expect([...functions.keys()].filter((name) => name !== 'placeEach').length).toBe(new Set([...nodeMap.nodes.values()].flatMap((node) => storageNodeOf(node).slots.flatMap((slot) => placerAt(slot, nodeMap) ?? []))).size);
});

it('reads a list node that is an array\'s only item as that list, unless the list holds its own kind', async () => {
	const { nodeMap, slotAt } = await demo();
	const alone = (kind: string, spread = false) => aloneInArray(nodeMap.nodes.get(kind)!, nodeMap, spread);
	const [list] = nodeMap.nodes.get('arguments') === undefined ? [] : storageNodeOf(nodeMap.nodes.get('arguments')!).slots;
	const held = nodeMap.nodes.get('argument_list')!;
	expect(alone('argument_list')).toEqual(['argument_list']);
	expect(alone('arguments')).toEqual(['argument_list']);
	expect(alone('arguments', true)).toEqual(['arguments', 'argument_list']);
	expect(alone('block')).toEqual([]);
	expect(itemSlotAt(list!, nodeMap)).toBe(storageNodeOf(held).slots[0]);
	expect(itemSlotAt(slotAt('loop', 'body'), nodeMap)).toBeUndefined();
});
