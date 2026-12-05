import { describe, expect, it } from 'vitest';
import { compileNodeMap, storageNodeOf } from '../src/codegen-surface.ts';

const nodeMap = await compileNodeMap('typescript');
const slotsOf = (kind: string) => {
	const node = storageNodeOf(nodeMap.nodes.get(kind)!);
	if (!('slots' in node)) throw new Error(`Expected ${kind} to carry slots`);
	return node.slots;
};
const slotOf = (kind: string, name: string) => slotsOf(kind).find((slot) => slot.name === name)!;

describe('the wordsets a slot is stamped with', () => {
	it('stamps a slot with its own set', () => {
		expect(slotOf('member_expression', 'property').effectiveWordsets).toEqual(['properties']);
		expect(slotOf('nested_identifier', 'name').effectiveWordsets).toEqual(['global']);
	});

	it('stamps the leaf with the words reserved under every set a holder stamps', () => {
		expect(nodeMap.wordLeafReserved).toEqual([]);
	});

	it('stamps the words a slot refuses beyond the leaf guard, and only there', () => {
		expect(slotOf('nested_identifier', 'name').reservedWords).toContain('for');
		expect(slotOf('member_expression', 'property').reservedWords).toBeUndefined();
		expect(slotOf('program', 'statements').reservedWords).toBeUndefined();
	});
});
