import { describe, expect, it } from 'vitest';
import { FIELD, PATTERN, REPEAT1, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { AssembledBranch, AssembledPattern, type AssembledNode } from '../../compiler/model/node-map.ts';
import { flatten } from '../../compiler/flatten.ts';
import type { SeqRule } from '@semmetree/model/rule';
import { makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { querySlotRows } from '../client-utils.ts';
import { entriesOf } from './support/kind-entries.ts';

const withSlot = (field: string) =>
	withGeneratedIdTables((kindEntries) => {
		const rule: SeqRule<'link'> = { type: SEQ, members: [{ type: FIELD, name: field, content: { type: SYMBOL, name: 'identifier' } }] };
		const flat = flatten(rule);
		return makeNodeMapWith(
			new Map<string, AssembledNode>([
				['probe', new AssembledBranch('probe', flat, flat, { kindEntries })],
				['identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries })]
			])
		);
	}).nodeMap;

describe('querySlotRows', () => {
	it('numbers each slot of a kind by its node field, and names the key the node stores it under and the kinds it can hold', () => {
		const nodeMap = withSlot('target');
		const rows = [...querySlotRows(nodeMap, entriesOf(nodeMap)).values()];
		expect(rows).toEqual([[{ accessor: 'target', slot: 0, storageKey: '_target', place: { word: 2, run: false }, held: [nodeMap.nodes.get('identifier')!.kindId] }]]);
	});

	it('refuses a slot that holds a kind without an id, which no condition on its items could test', () => {
		expect(() => querySlotRows(withSlot('target'), [])).toThrow(/identifier, which probe's slot target holds, has no kind id/);
	});

	it('refuses a repeated keyword without a kind id, which a view could not give one by one', () => {
		const repeated: SeqRule<'link'> = { type: SEQ, members: [{ type: FIELD, name: 'marks', content: { type: REPEAT1, content: { type: STRING, value: '*' } } }] };
		const { nodeMap } = withGeneratedIdTables((kindEntries) => {
			const flat = flatten(repeated);
			return makeNodeMapWith(new Map<string, AssembledNode>([['probe', new AssembledBranch('probe', flat, flat, { kindEntries })]]));
		});
		expect(() => querySlotRows(nodeMap, [])).toThrow(/probe's slot marks repeats "\*", which has no kind id/);
	});

	it('refuses a slot read as `is`, the name a where condition tests a modifier by', () => {
		expect(() => querySlotRows(withSlot('is'), [])).toThrow(/probe's slot is is read as `is`, which a where condition reserves for modifiers/);
	});
});
