import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { armsOf, kindsTakenBare, nodePlacementsAt } from '../../compiler/model/from.ts';
import { aloneInArray, nestsInArray } from '../../compiler/model/held-lists.ts';
import { storageNodeOf } from '../../compiler/model/node-map.ts';
import type { NodeMap } from '../../compiler/types.ts';

const placementAt = (nodeMap: NodeMap, holder: string, slot: string, kind: string) =>
	nodePlacementsAt(storageNodeOf(nodeMap.nodes.get(holder)!).slots.find(({ name }) => name === slot)!, nodeMap).find((placed) => placed.kind === kind);

const takerAt = (nodeMap: NodeMap, holder: string, slot: string, kind: string): string | undefined => placementAt(nodeMap, holder, slot, kind)?.taker;

describe('where a node goes in the grammars', () => {
	it('puts every item of a list where one of them goes, when no other kind of the slot can hold it', async () => {
		const { nodeMap: go } = await emitReadyModel('go');
		expect(takerAt(go, 'if_statement', 'alternative', 'identifier')).toBe('block');
		expect(takerAt(go, 'if_statement', 'alternative', 'call_expression_call')).toBe('block');
		const { nodeMap: python } = await emitReadyModel('python');
		expect(takerAt(python, 'if_statement', 'alternative', 'call')).toBe('else_clause');
		expect(takerAt(python, 'if_statement', 'alternative', 'if_statement')).toBe('else_clause');
	});

	it('takes at a slot of one kind what the slots inside that kind take', async () => {
		const { nodeMap } = await emitReadyModel('go');
		expect(takerAt(nodeMap, 'statement_list', 'item', 'identifier')).toBe('expression_statement');
		expect(takerAt(nodeMap, 'block', 'statements', 'identifier')).toBe('statement_list');
		expect(takerAt(nodeMap, 'function_declaration', 'body', 'identifier')).toBe('block');
	});

	it('places no node that several kinds of the slot take, each with text of its own', async () => {
		const { nodeMap } = await emitReadyModel('go');
		const { branchKinds } = armsOf(storageNodeOf(nodeMap.nodes.get('statement_list')!).slots[0]!, nodeMap);
		expect(branchKinds.filter((kind) => kindsTakenBare(kind, nodeMap).has('const_spec_explicit'))).toEqual(['const_declaration', 'for_statement_bare', 'block']);
		expect(takerAt(nodeMap, 'statement_list', 'item', 'const_spec_explicit')).toBeUndefined();
		expect(takerAt(nodeMap, 'block', 'statements', 'const_spec_explicit')).toBeUndefined();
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
		expect(nestsInArray(go.nodes.get('elided_literal_value')!, go)).toBe(true);
		expect(aloneInArray(go.nodes.get('elided_literal_value')!, go, true)).not.toContain('elided_literal_value');
		expect(nestsInArray(go.nodes.get('literal_value')!, go)).toBe(false);
		const { nodeMap: python } = await emitReadyModel('python');
		expect(nestsInArray(python.nodes.get('dictionary')!, python)).toBe(false);
	});

	it('puts a node with a comment before it into the list that opens on a new line, not into the kind that stays on the line', async () => {
		const { nodeMap } = await emitReadyModel('python');
		expect(placementAt(nodeMap, 'while_statement', 'body', 'identifier')).toEqual({ kind: 'identifier', taker: 'suite_inline', takerWithLeading: 'suite_block' });
		expect(placementAt(nodeMap, 'while_statement', 'body', 'if_statement')).toEqual({ kind: 'if_statement', taker: 'suite_block' });
		expect(placementAt(nodeMap, 'class_definition', 'body', 'identifier')?.takerWithLeading).toBe('suite_block_class_declaration');
	});
});
