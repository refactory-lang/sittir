import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '../../../__tests__/helpers/timeouts.ts';
import { emitReadyModel } from '../../../__tests__/helpers/emit-ready-model.ts';
import { AbstractAssembledCompound, isNodeRef, storageKindOfRef, storageNodeOf } from '../node-map.ts';
import type { NodeMap } from '../../types.ts';
import { bareAcceptClosure } from '../../../emitters/from.ts';

function slotKinds(nodeMap: NodeMap, kind: string, slot: string): string[] {
	const node = storageNodeOf(nodeMap.nodes.get(kind));
	if (!(node instanceof AbstractAssembledCompound)) throw new Error(`${kind} is not a compound`);
	return node.slots.find((each) => each.name === slot)!.values.flatMap((value) => (isNodeRef(value) && value.node !== undefined ? [storageKindOfRef(value.node)] : []));
}

describe('a copy shown under its source name', () => {
	it(
		'folds into its source when it has the source fields and layout, narrows every slot and adds no option slot',
		async () => {
			const { nodeMap } = await emitReadyModel('go');
			expect(nodeMap.copyFolds?.get('_pointer_type_field_declaration_arm')).toEqual({
				copy: '_pointer_type_field_declaration_arm',
				copyId: 268,
				source: 'pointer_type',
				narrowing: [{ slot: 'type', kinds: ['generic_type', 'identifier', 'qualified_type'] }]
			});
			expect(nodeMap.nodes.has('_pointer_type_field_declaration_arm')).toBe(false);
			expect(slotKinds(nodeMap, 'field_declaration_arm', 'type')).toEqual(['pointer_type', 'identifier', 'qualified_type', 'generic_type']);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		"lets a bare input reach the folded source only through the copy's narrowing",
		async () => {
			const { nodeMap, kindEntries } = await emitReadyModel('go');
			expect([...bareAcceptClosure(nodeMap, kindEntries).get('field_declaration_arm')!].sort()).toEqual(['generic_type', 'identifier', 'pointer_type', 'qualified_type']);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'stays its own kind when it does not narrow its source, with the reason',
		async () => {
			const { nodeMap } = await emitReadyModel('typescript');
			expect(nodeMap.copyFolds?.get('_formal_parameters_elements_set_accessor_signature')).toEqual({
				copy: '_formal_parameters_elements_set_accessor_signature',
				source: 'formal_parameters_elements',
				refused: 'its slots are not the source slots: it has item, trailing_comma where the source has item'
			});
			expect(nodeMap.copyFolds?.get('_formal_parameters_set_accessor_signature')).toEqual({
				copy: '_formal_parameters_set_accessor_signature',
				source: 'formal_parameters',
				refused: 'its layout is not the source layout: elements is required where the source has it optional'
			});
			expect(nodeMap.nodes.has('_formal_parameters_set_accessor_signature')).toBe(true);
			expect(nodeMap.nodes.has('_formal_parameters_elements_set_accessor_signature')).toBe(true);
		},
		FULL_PIPELINE_TIMEOUT
	);
});
