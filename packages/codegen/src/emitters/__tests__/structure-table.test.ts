import { beforeAll, describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { compileGrammar } from '../../compiler/compile.ts';
import { AssembledList, storageNodeOf, type AssembledNode, type AssembledNonterminal } from '../../compiler/model/node-map.ts';
import type { NodeMap } from '../../compiler/types.ts';
import { grammarPackage } from '../../grammars.ts';
import { utilsEmitInput } from '../client-utils.ts';
import type { StructureRow } from '@semmetree/types';
import { compoundStructureRow, listStructureRow, structureRowOfKind } from '../factories.ts';
import { membershipKindsOf } from '../membership.ts';
import { slotStoredIds } from '../shared.ts';
import { collectKindEntries, type KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';
import { entriesOf } from './support/kind-entries.ts';

/** Each slot whose row names kinds that admit not every id the slot stores, with those ids. */
function refusedIds(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly string[] {
	const idsOf = (kind: string): readonly number[] => [kind, ...membershipKindsOf([kind], nodeMap)].flatMap((member) => nodeMap.nodes.get(member)?.kindId ?? []);
	const admittedBy = new Map<number, number[]>();
	for (const [kind, { kindId }] of nodeMap.nodes) if (kindId !== undefined) admittedBy.set(kindId, [...(admittedBy.get(kindId) ?? [kindId]), ...idsOf(kind)]);
	return [...nodeMap.nodes].flatMap(([kind, node]) => {
		const row = structureRowOfKind(kind, nodeMap, kindEntries);
		const { slots = [] } = storageNodeOf(node) as { readonly slots?: readonly AssembledNonterminal[] };
		const named = [...(row?.nodeOnly ?? []).map(([key, label, , kinds]) => [key, label, kinds] as const), ...(row?.final ?? []).map(([key, label, rest, last]) => [key, label, [...rest, ...last]] as const)];
		return named.flatMap(([key, label, kinds]) => {
			if (kinds === undefined) return [];
			const admitted = new Set(kinds.flatMap((id) => admittedBy.get(id) ?? []));
			const slot = slots.find(({ storageKey }) => storageKey === key) ?? slots[0]!;
			const refused = slotStoredIds(slot, nodeMap, kindEntries).filter((id) => !admitted.has(id));
			return refused.length === 0 ? [] : [`${label}: ${refused.join(', ')}`];
		});
	});
}

describe('the structure table: what a built node of each kind must hold', () => {
	let nodeMap: NodeMap;
	let kindEntries: readonly KindEnumEntry[];
	const node = (kind: string): AssembledNode => nodeMap.nodes.get(kind)!;

	beforeAll(async () => {
		const { nodeMap: compiled, generatedIdTables } = await compileGrammar({ package: grammarPackage('python') });
		nodeMap = compiled;
		kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	}, FULL_PIPELINE_TIMEOUT);

	it('rows a compound by its stored slots: required ones, ones that hold one value, non-empty lists, and node-only slots with the builder labels', () => {
		expect(compoundStructureRow(node('decorated_definition') as never, nodeMap, kindEntries)).toEqual({
			kind: 'decorated_definition',
			required: [['_definition', 'definition']],
			single: [['_definition', 'DecoratedDefinition.definition']],
			nonEmpty: [['_decorators', 'decorated_definition.decorators']],
			nodeOnly: [
				['_decorators', 'DecoratedDefinition.decorators', 'a built Decorator', [node('decorator').kindId!]],
				[
					'_definition',
					'DecoratedDefinition.definition',
					'a built ClassDefinition / FunctionDefinition',
					[node('class_definition').kindId!, node('function_definition').kindId!].sort((a, b) => a - b)
				]
			],
			config: ['decorators', 'definition'],
			lists: [['decorators', false, 'key']]
		});
		expect(compoundStructureRow(node('case_clause') as never, nodeMap, kindEntries)).toMatchObject({
			hoisted: [['guard', 'CaseClause.guard', 'a built IfClause', [node('if_clause').kindId!, node('expression').kindId!].sort((a, b) => a - b)]]
		});
	});

	it('rows each scalar slot by its storage, options slots included: a boolean, a kind id of its kinds, one of its texts; and names the options slots', () => {
		const ids = (...kinds: string[]) => kinds.map((k) => node(k).kindId!).sort((a, b) => a - b);
		expect(compoundStructureRow(node('for_in_clause') as never, nodeMap, kindEntries)).toEqual({
			kind: 'for_in_clause',
			required: [
				['_target', 'target'],
				['_iterable', 'iterable']
			],
			single: [
				['_async', 'ForInClause.async'],
				['_target', 'ForInClause.target'],
				['_iterable', 'ForInClause.iterable']
			],
			nodeOnly: [
				['_target', 'ForInClause.target', 'a built Pattern / BareTuplePattern', ids('pattern', 'bare_tuple_pattern')],
				['_iterable', 'ForInClause.iterable', 'a built Exclude<Expression, ConditionalExpression | Lambda | NamedExpression>', ids('_disjunction')]
			],
			booleans: [['_async', 'ForInClause.async']],
			folds: [
				['_target', 'for_in_clause.target', node('spread_pattern').kindId!, ['list_splat_pattern']],
				['_target', 'for_in_clause.target', node('bare_tuple_pattern').kindId!, ['pattern_list']]
			],
			config: ['async', 'target', 'iterable']
		});
		expect(compoundStructureRow(node('complex_pattern') as never, nodeMap, kindEntries)).toMatchObject({
			booleans: [['_negative', 'ComplexPattern.negative']],
			kindIds: [['_operator', 'ComplexPattern.operator', ids('plus', 'dash')]]
		});
		expect(compoundStructureRow(node('integer_hex_plain') as never, nodeMap, kindEntries)).toEqual({
			kind: 'integer_hex_plain',
			config: ['radixPrefix', 'content'],
			required: [['_content', 'content']],
			single: [
				['_radix_prefix', 'IntegerHexPlain.radixPrefix'],
				['_content', 'IntegerHexPlain.content']
			],
			texts: [['_radix_prefix', 'IntegerHexPlain.radixPrefix', ['0x', '0X']]],
			options: ['radixPrefix']
		});
		expect(compoundStructureRow(node('integer_hex_long') as never, nodeMap, kindEntries)).toEqual({
			kind: 'integer_hex_long',
			config: ['radixPrefix', 'content', 'marker'],
			required: [['_content', 'content']],
			single: [
				['_radix_prefix', 'IntegerHexLong.radixPrefix'],
				['_content', 'IntegerHexLong.content'],
				['_marker', 'IntegerHexLong.marker']
			],
			texts: [
				['_radix_prefix', 'IntegerHexLong.radixPrefix', ['0x', '0X']],
				['_marker', 'IntegerHexLong.marker', ['L', 'l']]
			],
			options: ['radixPrefix', 'marker']
		});
	});

	it('names the word a node slot stores by id beside its node kinds', () => {
		const ids = ['identifier', 'attribute', 'subscript', 'underscore'].map((kind) => node(kind).kindId!).sort((a, b) => a - b);
		expect(compoundStructureRow(node('spread_pattern') as never, nodeMap, kindEntries)?.nodeOnly).toEqual([['_pattern', 'SpreadPattern.pattern', expect.any(String), ids]]);
	});

	it('rows a non-empty separated list by its elements, each held to what its storage takes', () => {
		const list = node('expression_list');
		expect(list).toBeInstanceOf(AssembledList);
		expect(listStructureRow(list as AssembledList, nodeMap, kindEntries)).toEqual({
			kind: 'expression_list',
			nonEmpty: [['_elements', 'expression_list.elements']],
			nodeOnly: [['_elements', 'ExpressionList.elements', 'a built Expression / ListSplat', [node('list_splat').kindId!, node('expression').kindId!]]],
			lists: [['elements', false, 0]],
			options: ['delimiter']
		});
	});

	it('admits in every row each id its slot stores', () => {
		expect(refusedIds(nodeMap, kindEntries)).toEqual([]);
	});

	it('carries the table into the language utils input by kind id', () => {
		const row = { kind: 'probe', nonEmpty: [['_items', 'probe.items']] } satisfies StructureRow;
		expect(utilsEmitInput({ grammar: 'python', nodeMap, kindEntries: entriesOf(nodeMap), structure: new Map([[7, row]]) }).structure).toEqual([[7, row]]);
	});
});

describe('the structure table: the words a list stores by id', () => {
	let nodeMap: NodeMap;
	let kindEntries: readonly KindEnumEntry[];
	const idOf = (kind: string): number => nodeMap.nodes.get(kind)!.kindId!;

	beforeAll(async () => {
		const { nodeMap: compiled, generatedIdTables } = await compileGrammar({ package: grammarPackage('java') });
		nodeMap = compiled;
		kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	}, FULL_PIPELINE_TIMEOUT);

	it('names them beside the node kinds in the row of the list, and where a setter reaches the list through the node around it', () => {
		const [, , , elements] = compoundStructureRow(nodeMap.nodes.get('modifiers') as never, nodeMap, kindEntries)!.nodeOnly![0]!;
		expect(elements).toEqual(expect.arrayContaining(['marker_annotation', 'annotation', 'static_keyword', 'final_keyword'].map(idOf)));
		const body = compoundStructureRow(nodeMap.nodes.get('class_declaration') as never, nodeMap, kindEntries)!.hoisted!.find(([property]) => property === 'body')!;
		expect(body[3]).toEqual(expect.arrayContaining(['class_body', 'field_declaration', 'empty_statement'].map(idOf)));
	});

	it('admits in every row each id its slot stores', () => {
		expect(refusedIds(nodeMap, kindEntries)).toEqual([]);
	});
});
