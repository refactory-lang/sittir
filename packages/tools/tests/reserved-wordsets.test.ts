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
		expect(slotOf('_import_alias_nested_identifier', 'name').effectiveWordsets).toEqual(['global']);
	});

	it('stamps the leaf with the words reserved under every set a holder stamps', () => {
		expect(nodeMap.wordLeafReserved).toEqual([]);
	});

	it('stamps every slot that holds the word with the words it refuses, and no other slot', () => {
		expect(slotOf('_import_alias_nested_identifier', 'name').reservedWords).toContain('for');
		expect(slotOf('member_expression', 'property').reservedWords).toEqual([]);
		expect(slotOf('program', 'statements').reservedWords).toBeUndefined();
	});
});
