import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';
import { FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL, CHOICE } from '@semmetree/model/rule-types';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const repeat = (content: unknown) => ({ type: REPEAT, content });

const RULES = {
	program: repeat(sym('construct')),
	construct: seq(field('name', sym('identifier')), str('('), field('arguments', sym('items')), str(')')),
	items: seq(field('item', sym('item')), repeat(seq(str(','), field('item', sym('item'))))),
	item: field('content', choice(sym('keyword'), sym('word'))),
	keyword: seq(field('name', sym('identifier')), str('='), field('value', sym('word'))),
	word: { type: PATTERN, value: '[a-z]+' },
	identifier: { type: PATTERN, value: '[A-Z]+' }
} as never;

const CLAIMS = ['(construct name: (_) @type) @pattern.expression.call.construct', '(item content: (_) @element)', '(keyword) @pattern.element.struct.field', '(keyword name: (_) @name value: (_) @pattern)'];
const SIBLINGS = '(construct arguments: (items item: (_) @arguments item: (item (keyword)) @fields))';
const LINES = ['(construct arguments: (items item: (_) @arguments))', '(construct arguments: (items item: (item (keyword)) @fields))'];

const tableOf = async (claims: readonly string[]) => {
	const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings([...CLAIMS, ...claims].join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	return { kindOf: (kind: string) => nodeMap.nodes.get(kind)!.kindId!, table: emitPortable(input, nodeMap, kindEntries, new Map()).emit.table };
};
const slotsOf = (table: Awaited<ReturnType<typeof tableOf>>['table']): readonly PortableSlotRoute[] => table.paths['pattern.expression.call.construct']!.arms[0]!.slots;
const seatedKinds = (slot: PortableSlotRoute | undefined): readonly number[] => [...new Set((slot?.seats ?? []).flatMap((seat) => seat.kinds))].sort((a, b) => a - b);

describe('two captures that split one list by the kind its items seat', () => {
	it('read and build each only the items whose seat holds its kinds, in the order the pattern states', async () => {
		const { table, kindOf } = await tableOf([SIBLINGS]);
		const slots = slotsOf(table);
		expect(slots.map((slot) => slot.name)).toEqual(['type', 'arguments', 'fields']);
		const [args, fields] = [slots.find((slot) => slot.name === 'arguments'), slots.find((slot) => slot.name === 'fields')];
		expect(fields?.reads).toEqual([kindOf('keyword')]);
		expect(seatedKinds(fields)).toEqual([kindOf('keyword')]);
		expect(args?.reads).toEqual([kindOf('word')]);
		expect(seatedKinds(args)).toEqual([kindOf('word')]);
	});

	it('leave a capture alone at its path unnarrowed, since its child test splits no list', async () => {
		const { table, kindOf } = await tableOf(['(construct arguments: (items item: (item (keyword)) @fields))']);
		const fields = slotsOf(table).find((slot) => slot.name === 'fields');
		expect(fields?.reads).toBeUndefined();
		expect(seatedKinds(fields)).toEqual([kindOf('word'), kindOf('keyword')].sort((a, b) => a - b));
	});

	it('keep the kinds every pattern of one capture holds where its routes join', async () => {
		const { table, kindOf } = await tableOf([SIBLINGS, '(construct arguments: (items item: (_) @arguments item: (item (word)) @fields))']);
		expect(seatedKinds(slotsOf(table).find((slot) => slot.name === 'fields'))).toEqual([kindOf('word'), kindOf('keyword')].sort((a, b) => a - b));
	});

	it.each([
		['in the order the list holds them', LINES],
		['in the other order', [...LINES].reverse()]
	])('are refused as separate patterns, %s, since no pattern states their order', async (_, lines) => {
		await expect(tableOf(lines)).rejects.toThrow(/@arguments and @fields fill one list.*siblings in one pattern/);
	});
});
