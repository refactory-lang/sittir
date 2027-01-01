import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';
import { AssembledBranch, AssembledEnum, AssembledPattern, AssembledSupertype } from '../../compiler/model/node-map.ts';
import type { AssembledNode } from '../../compiler/model/node-map.ts';
import type { ChoiceRule, SeqRule } from '@semmetree/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import { kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { bareAcceptClosure } from '../../compiler/model/from.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

/**
 * Mirrors typescript's `function_declaration.return_type`: the slot admits
 * only the wrapper `type_annotation`, whose sole slot is the `_type`
 * supertype, one member of which is the enum `predefined_type`. A bare
 * member id (`TSKindId.StringKeyword`) given at the parent slot is what the
 * wrapper's slot admits, so rule 5 hoists it through the wrapper exactly as
 * it would a node — which needs the enum's member ids in the wrapper's
 * bare-accept set.
 */
const KIND_ENTRIES: KindEnumEntry[] = [
	{
		id: 1,
		kind: 'string_keyword',
		member: 'StringKeyword',
		symbolName: 'predefined_type',
		literalText: 'string',
		anon: true
	},
	{
		id: 2,
		kind: 'number_keyword',
		member: 'NumberKeyword',
		symbolName: 'predefined_type',
		literalText: 'number',
		anon: true
	},
	{ id: 3, kind: 'identifier', member: 'Identifier' },
	{ id: 4, kind: 'type_annotation', member: 'TypeAnnotation' },
	{ id: 5, kind: 'predefined_type', member: 'PredefinedType' },
	{ id: 6, kind: 'function', member: 'Function' }
];

function makeNodeMap(kindEntries: readonly GeneratedKindEntry[]) {
	const wrapperRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{ type: STRING, value: ':' },
			{ type: FIELD, name: 'type', content: { type: SYMBOL, name: '_type' } }
		]
	};
	const typeRule: ChoiceRule = {
		type: CHOICE,
		members: [
			{ type: SYMBOL, name: 'identifier' },
			{ type: SYMBOL, name: 'predefined_type' }
		]
	};
	const nodes = new Map<string, AssembledNode>();
	nodes.set('type_annotation', new AssembledBranch('type_annotation', flatten(wrapperRule), flatten(wrapperRule), { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	nodes.set(
		'predefined_type',
		new AssembledEnum(
			'predefined_type',
			{
				type: CHOICE,
				members: [
					{ type: STRING, value: 'string' },
					{ type: STRING, value: 'number' }
				]
			},
			{ kindEntries }
		)
	);
	nodes.set('_type', new AssembledSupertype('_type', typeRule, [{ name: 'identifier' }, { name: 'predefined_type' }], { kindEntries }));
	const functionRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{ type: STRING, value: 'function' },
			{ type: FIELD, name: 'return_type', content: { type: SYMBOL, name: 'type_annotation' } }
		]
	};
	nodes.set('function', new AssembledBranch('function', flatten(functionRule), flatten(functionRule), { kindEntries }));
	return makeNodeMapWith(nodes);
}

describe('a wrapper over an enum-bearing slot accepts the enum members bare (rule 5)', () => {
	const { nodeMap, generatedIdTables } = withIdTables(makeNodeMap, kindIdTablesOf(KIND_ENTRIES));

	it('the closure names the enum and each of its member kinds', () => {
		const accepted = bareAcceptClosure(nodeMap, KIND_ENTRIES).get('type_annotation');
		expect(accepted).toBeDefined();
		expect([...accepted!]).toEqual(
			expect.arrayContaining(['identifier', 'predefined_type', 'string_keyword', 'number_keyword'])
		);
	});

	const { loose, kinds } = looseModule({ grammar: 'synth', nodeMap, generatedIdTables }, { place: (value) => ({ placed: value }) });

	it('a member id given at the wrapper goes into it as it is', () => {
		expect(loose.coerceToTypeAnnotation!(kinds.StringKeyword)).toMatchObject({ builder: 'buildTypeAnnotation', args: [kinds.StringKeyword] });
	});

	it('a member id given where the wrapper goes is placed in the wrapper, as a node is', () => {
		expect(loose.coerceToFunction!({ returnType: kinds.NumberKeyword })).toMatchObject({ builder: 'buildFunction', args: [{ placed: kinds.NumberKeyword }] });
	});

	it('a number that is no member id is no member', () => {
		expect(() => loose.coerceToTypeAnnotation!(kinds.TypeAnnotation)).toThrow(/TypeAnnotation\.type: takes/);
	});
});
