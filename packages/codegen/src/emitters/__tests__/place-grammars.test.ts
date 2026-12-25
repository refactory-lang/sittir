import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { nodePlacementsAt } from '../../compiler/model/from.ts';
import { aloneInArray, nestsInArray } from '../../compiler/model/held-lists.ts';
import { storageNodeOf } from '../../compiler/model/node-map.ts';
import type { NodeMap } from '../../compiler/types.ts';

const takerAt = (nodeMap: NodeMap, holder: string, slot: string, kind: string): string | undefined =>
	nodePlacementsAt(storageNodeOf(nodeMap.nodes.get(holder)!).slots.find(({ name }) => name === slot)!, nodeMap).find((placed) => placed.kind === kind)?.taker;

describe('where a node goes in the grammars', () => {
	it('puts every item of a list where one of them goes, when no other kind of the slot can hold it', async () => {
		const { nodeMap: go } = await emitReadyModel('go');
		expect(takerAt(go, 'if_statement', 'alternative', 'identifier')).toBe('block');
		expect(takerAt(go, 'if_statement', 'alternative', 'call_expression')).toBe('block');
		const { nodeMap: python } = await emitReadyModel('python');
		expect(takerAt(python, 'if_statement', 'alternative', 'call')).toBe('else_clause');
		expect(takerAt(python, 'if_statement', 'alternative', 'if_statement')).toBe('else_clause');
	});

	it('opens no kind that takes only its own body there', async () => {
		const { nodeMap } = await emitReadyModel('typescript');
		expect(takerAt(nodeMap, 'class_body', 'members', 'statement_block')).toBe('class_static_block');
		expect(takerAt(nodeMap, 'class_body', 'members', 'yield_expression')).toBeUndefined();
	});

	it('takes the items of a list the slot holds in a narrower form', async () => {
		const { nodeMap } = await emitReadyModel('java');
		expect(takerAt(nodeMap, 'method_reference', 'type_arguments', 'identifier')).toBe('type_arguments');
	});

	it('reads a list alone in an array as an item where the list can hold one of its own without adding text', async () => {
		const { nodeMap: go } = await emitReadyModel('go');
		expect(nestsInArray(go.nodes.get('literal_value')!, go)).toBe(true);
		expect(aloneInArray(go.nodes.get('literal_value')!, go)).not.toContain('literal_value');
		const { nodeMap: python } = await emitReadyModel('python');
		expect(nestsInArray(python.nodes.get('dictionary')!, python)).toBe(false);
	});
});
