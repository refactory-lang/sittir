import { CHOICE, FIELD, PATTERN, SEQ, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { looseModule, type BuilderCall } from '../../__tests__/helpers/loose-module.ts';
import { AssembledBranch, AssembledPattern, AssembledSupertype } from '../../compiler/model/node-map.ts';
import type { AssembledNode } from '../../compiler/model/node-map.ts';
import type { SeqRule } from '@semmetree/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import { claiming, kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

const slotRule: SeqRule<'link'> = {
	type: SEQ,
	members: [{ type: FIELD, name: 'value', content: { type: SYMBOL, name: '_expression' } }]
};

const entries: KindEnumEntry[] = [
	{ id: 1, lexicalRank: 1, kind: 'number', member: 'Number' },
	{ id: 2, lexicalRank: 2, kind: 'let_declaration', member: 'LetDeclaration' }
];

type NumberBuilder = (v: number | bigint) => unknown;

function valueOf(numberPattern: string): NumberBuilder {
	const { nodeMap, generatedIdTables } = withIdTables((kindEntries) => {
		const nodes = new Map<string, AssembledNode>();
		nodes.set('number', new AssembledPattern('number', { type: PATTERN, value: numberPattern }, { kindEntries, factoryName: 'number' }));
		nodes.set(
			'_expression',
			new AssembledSupertype('_expression', { type: CHOICE, members: [{ type: SYMBOL, name: 'number' }] }, [{ name: 'number' }], { kindEntries })
		);
		nodes.set('let_declaration', new AssembledBranch('let_declaration', flatten(slotRule), flatten(slotRule), { kindEntries }));
		return claiming(makeNodeMapWith(nodes), [['number', 'literal.number']]);
	}, kindIdTablesOf(entries));
	const { loose } = looseModule({ grammar: 'synth', nodeMap, generatedIdTables });
	return (value) => (loose.coerceToLetDeclaration!({ value }) as BuilderCall).args[0];
}

describe('a number resolves to the numeric leaf whose guard spells it', () => {
	it('refuses a negative number when the leaf rejects a sign', () => {
		const built = valueOf('[0-9]+');
		expect(built(1)).toEqual({ builder: 'buildNumber', args: ['1'] });
		expect(() => built(-1)).toThrow(/-1: a negative number is a unary minus applied to a positive literal/);
	});

	it('builds a negative number as the leaf when the leaf spells a sign', () => {
		const built = valueOf('-?[0-9]+');
		expect(built(-1)).toEqual({ builder: 'buildNumber', args: ['-1'] });
		expect(built(-1n)).toEqual({ builder: 'buildNumber', args: ['-1'] });
		expect(() => built(-(2 ** 53))).toThrow(/pass it as a bigint/);
	});

	it('builds a negative float that one of the guard forms spells with a sign', () => {
		const built = valueOf('\\d+\\.\\d+|-?\\d+[eE][+-]?\\d+');
		expect(built(-1e21)).toEqual({ builder: 'buildNumber', args: ['-1e+21'] });
		expect(() => built(-1.5)).toThrow(/-1.5: a negative number is a unary minus applied to a positive literal/);
	});

	it('builds a negative number that a signed float form beside an integer run spells', () => {
		const built = valueOf('[0-9]+|-?[0-9]+\\.[0-9]+');
		expect(built(-1.5)).toEqual({ builder: 'buildNumber', args: ['-1.5'] });
		expect(() => built(-1)).toThrow(/-1: a negative number is a unary minus applied to a positive literal/);
	});
});
