import { beforeAll, describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { compileGrammar } from '../../compiler/compile.ts';
import { AssembledList, type AssembledNode } from '../../compiler/model/node-map.ts';
import type { NodeMap } from '../../compiler/types.ts';
import { grammarPackage } from '../../grammars.ts';
import { utilsEmitInput } from '../client-utils.ts';
import type { StructureRow } from '@semmetree/types';
import { compoundStructureRow, listStructureRow } from '../factories.ts';
import { collectKindEntries, type KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';
import { entriesOf } from './support/kind-entries.ts';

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
			hoisted: [['guard', 'CaseClause.guard', 'a built IfClause', [node('if_clause').kindId!, node('expression').kindId!, node('named_expression').kindId!].sort((a, b) => a - b)]]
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
				['_iterable', 'ForInClause.iterable', 'a built Exclude<Expression, ConditionalExpression | Lambda>', ids('_disjunction')]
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

	it('rows a non-empty separated list by its elements, each held to what its storage takes', () => {
		const list = node('expression_list');
		const ids = (...kinds: string[]) => kinds.map((k) => node(k).kindId!).sort((a, b) => a - b);
		expect(list).toBeInstanceOf(AssembledList);
		expect(listStructureRow(list as AssembledList, nodeMap, kindEntries)).toEqual({
			kind: 'expression_list',
			nonEmpty: [['_elements', 'expression_list.elements']],
			nodeOnly: [['_elements', 'ExpressionList.elements', 'a built Expression / NamedExpression / ListSplat', ids('named_expression', 'list_splat', 'expression')]],
			narrowings: [
				[
					'a expression_list whose elements is ellipsis / true / false / none / list_splat / expression',
					[['elements', ids('ellipsis', 'true', 'false', 'none', 'list_splat', 'expression'), true]]
				]
			],
			lists: [['elements', false, 0]],
			options: ['delimiter']
		});
	});

	it('carries the table into the language utils input by kind id', () => {
		const row = { kind: 'probe', nonEmpty: [['_items', 'probe.items']] } satisfies StructureRow;
		expect(utilsEmitInput({ grammar: 'python', nodeMap, kindEntries: entriesOf(nodeMap), structure: new Map([[7, row]]) }).structure).toEqual([[7, row]]);
	});
});
