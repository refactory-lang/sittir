import { CHOICE, FIELD, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';
import { AssembledBranch, AssembledEnum, AssembledKeyword, AssembledSupertype } from '../../compiler/model/node-map.ts';
import type { AssembledNode } from '../../compiler/model/node-map.ts';
import type { SeqRule } from '@semmetree/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import { claiming, kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { scalarLeafKinds } from '../shared.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';
import { emitTypes } from '../types.ts';

/**
 * A JavaScript boolean resolves to the grammar's own true/false kind id,
 * which the bindings claim: a text of an enum (rust `boolean_literal`),
 * or a keyword kind of its own (typescript, python's `True`).
 */
const slotRule: SeqRule<'link'> = {
	type: SEQ,
	members: [{ type: FIELD, name: 'value', content: { type: SYMBOL, name: '_expression' } }]
};

describe('a boolean resolves to the enum member of the two texts', () => {
	const entries: KindEnumEntry[] = [
		{
			id: 1,
			lexicalRank: 1,
			kind: 'true_keyword',
			member: 'TrueKeyword',
			symbolName: 'boolean_literal',
			literalText: 'true',
			anon: true
		},
		{
			id: 2,
			lexicalRank: 2,
			kind: 'false_keyword',
			member: 'FalseKeyword',
			symbolName: 'boolean_literal',
			literalText: 'false',
			anon: true
		},
		{ id: 3, lexicalRank: 3, kind: 'boolean_literal', member: 'BooleanLiteral' },
		{ id: 4, lexicalRank: 4, kind: 'let_declaration', member: 'LetDeclaration' }
	];
	const { nodeMap, generatedIdTables } = withIdTables((kindEntries) => {
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'boolean_literal',
		new AssembledEnum(
			'boolean_literal',
			{
				type: CHOICE,
				members: [
					{ type: STRING, value: 'true' },
					{ type: STRING, value: 'false' }
				]
			},
			{ kindEntries }
		)
	);
	nodes.set(
		'_expression',
		new AssembledSupertype('_expression', { type: CHOICE, members: [{ type: SYMBOL, name: 'boolean_literal' }] }, [
			{ name: 'boolean_literal' }
		], { kindEntries })
	);
	nodes.set('let_declaration', new AssembledBranch('let_declaration', flatten(slotRule), flatten(slotRule), { kindEntries }));
	return claiming(makeNodeMapWith(nodes), [['boolean_literal', 'literal.boolean.true', 'true'], ['boolean_literal', 'literal.boolean.false', 'false']]);
	}, kindIdTablesOf(entries));

	it('names the two member kinds, for the resolver and the scalar type map alike', () => {
		expect(scalarLeafKinds(nodeMap).boolean).toEqual({
			trueKind: 'true_keyword',
			falseKind: 'false_keyword'
		});
	});

	it('builds with the id of the member that spells it', () => {
		const { loose, kinds } = looseModule({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(loose.coerceToLetDeclaration!({ value: true })).toMatchObject({ builder: 'buildLetDeclaration', args: [kinds.TrueKeyword] });
		expect(loose.coerceToLetDeclaration!({ value: false })).toMatchObject({ args: [kinds.FalseKeyword] });
	});
	it('emits one literal-valued scalar row per boolean member', () => {
		const emitted = emitTypes({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(emitted).toContain('[TSKindId.TrueKeyword]: true;');
		expect(emitted).toContain('[TSKindId.FalseKeyword]: false;');
		expect(emitted).not.toContain('  boolean:');
	});
});

describe('a boolean resolves to the keyword kinds of the two texts, whatever their case', () => {
	const entries: KindEnumEntry[] = [
		{ id: 1, lexicalRank: 1, kind: 'true', member: 'True', symbolName: 'true', literalText: 'True', anon: true },
		{ id: 2, lexicalRank: 2, kind: 'false', member: 'False', symbolName: 'false', literalText: 'False', anon: true },
		{ id: 3, lexicalRank: 3, kind: 'let_declaration', member: 'LetDeclaration' }
	];
	const { nodeMap, generatedIdTables } = withIdTables((kindEntries) => {
	const nodes = new Map<string, AssembledNode>();
	nodes.set('true', new AssembledKeyword('true', { type: STRING, value: 'True' }, { kindEntries }));
	nodes.set('false', new AssembledKeyword('false', { type: STRING, value: 'False' }, { kindEntries }));
	nodes.set(
		'_expression',
		new AssembledSupertype(
			'_expression',
			{
				type: CHOICE,
				members: [
					{ type: SYMBOL, name: 'true' },
					{ type: SYMBOL, name: 'false' }
				]
			},
			[{ name: 'true' }, { name: 'false' }]
		, { kindEntries })
	);
	nodes.set('let_declaration', new AssembledBranch('let_declaration', flatten(slotRule), flatten(slotRule), { kindEntries }));
	return claiming(makeNodeMapWith(nodes), [['true', 'literal.boolean.true'], ['false', 'literal.boolean.false']]);
	}, kindIdTablesOf(entries));

	it('names the two keyword kinds, for the resolver and the scalar type map alike', () => {
		expect(scalarLeafKinds(nodeMap).boolean).toEqual({
			trueKind: 'true',
			falseKind: 'false'
		});
	});

	it('builds with the id of the keyword that spells it', () => {
		const { loose, kinds } = looseModule({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(loose.coerceToLetDeclaration!({ value: true })).toMatchObject({ builder: 'buildLetDeclaration', args: [kinds.True] });
		expect(loose.coerceToLetDeclaration!({ value: false })).toMatchObject({ args: [kinds.False] });
	});
	it('emits literal-valued scalar rows for keyword kinds', () => {
		const emitted = emitTypes({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(emitted).toContain('[TSKindId.True]: true;');
		expect(emitted).toContain('[TSKindId.False]: false;');
		expect(emitted).not.toContain('  boolean:');
	});
});

describe('a grammar with no scalar kinds', () => {
	const entries: KindEnumEntry[] = [
		{ id: 1, lexicalRank: 1, kind: 'mode', member: 'Mode' },
		{ id: 2, lexicalRank: 2, kind: 'let_declaration', member: 'LetDeclaration' }
	];
	const { nodeMap, generatedIdTables } = withIdTables((kindEntries) => {
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'mode',
		new AssembledEnum(
			'mode',
			{
				type: CHOICE,
				members: [
					{ type: STRING, value: 'a' },
					{ type: STRING, value: 'b' }
				]
			},
			{ kindEntries }
		)
	);
	nodes.set(
		'_expression',
		new AssembledSupertype('_expression', { type: CHOICE, members: [{ type: SYMBOL, name: 'mode' }] }, [{ name: 'mode' }], { kindEntries })
	);
	nodes.set('let_declaration', new AssembledBranch('let_declaration', flatten(slotRule), flatten(slotRule), { kindEntries }));
	return makeNodeMapWith(nodes);
	}, kindIdTablesOf(entries));

	it('refuses a boolean', () => {
		expect(scalarLeafKinds(nodeMap).boolean).toBeUndefined();
		const { loose } = looseModule({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(() => loose.coerceToLetDeclaration!({ value: true })).toThrow(/LetDeclaration\.value: takes/);
	});
});
