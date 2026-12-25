import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';

const storages = ['arena', 'object'] as const;
const engines = Object.fromEntries(
	await Promise.all(
		storages.map(async (nodeStorage) => [
			nodeStorage,
			{
				ts: await sharedEngine(() => createEngine(typescript, { nodeStorage })),
				strict: await sharedEngine(() => createEngine(typescript, { nodeStorage, api: 'strict' }))
			}
		])
	)
);

describe.each(storages)('a word is checked where its text becomes a leaf (%s storage)', (nodeStorage) => {
	const { ts, strict } = engines[nodeStorage]!;

	it('builds a node value whose word the slot reserves, since the leaf was checked where it was built', () => {
		expect(strict.build.importSpecifierName({ name: strict.build.identifier('class') } as never).$render!()).toBe('class');
		expect(ts.build.importSpecifierName({ name: ts.build.identifier('class') } as never).$render!()).toBe('class');
		expect(strict.build.throwStatement(strict.build.identifier('for') as never).$render!()).toBe('throw for;');
	});

	it("builds a node value spelled as the slot's keyword", () => {
		expect(ts.build.exportSpecifier({ name: ts.build.identifier('default') } as never).$render!()).toBe('default');
	});

	it('refuses text the slot reserves, naming the slot', () => {
		expect(() => ts.build.importSpecifierName({ name: 'class' } as never)).toThrow("ImportSpecifierName.name: 'class' is a reserved word");
		expect(() => ts.build.importSpecifierName({ name: { $type: ts.kinds.Identifier, text: 'class' } } as never)).toThrow("ImportSpecifierName.name: 'class' is a reserved word");
		expect(() => ts.build.throwStatement('for' as never)).toThrow("ThrowStatement.expression: 'for' is a reserved word");
		expect(() => ts.build.qualifiedIdentifier({ qualifier: 'for', name: 'a' } as never)).toThrow("QualifiedIdentifier.qualifier: 'for' is a reserved word");
		expect(() => ts.build.variableDeclaratorPlain({ name: 'for' } as never)).toThrow("VariableDeclaratorPlain.name: 'for' is a reserved word");
	});

	it('refuses text a list reserves for its items, naming the slot', () => {
		expect(() => ts.build.types('T', 'class' as never)).toThrow("Types.items: 'class' is a reserved word");
		expect(() => ts.build.typeArguments('T', 'class' as never)).toThrow("Types.items: 'class' is a reserved word");
		expect(() => ts.build.tupleType('T', 'class' as never)).toThrow("TupleTypeMembers.items: 'class' is a reserved word");
		expect(ts.build.typeArguments('T', 'U').$render!()).toBe('<T, U>');
		expect(() => ts.build.typeParametersElements('T', 'class' as never)).toThrow("TypeParametersElements.items: 'class' is a reserved word");
		expect(ts.build.exportSpecifiers('a', 'default').$render!()).toBe('a, default');
	});

	it("refuses a word's text spelled as the slot's keyword, and builds the keyword from it", () => {
		expect(() => ts.build.exportSpecifier({ name: { $type: ts.kinds.Identifier, text: 'default' } } as never)).toThrow("ExportSpecifier.name: 'default' is this slot's keyword");
		expect(ts.build.exportSpecifier({ name: 'default' } as never).$render!()).toBe('default');
	});

	it('builds text the slot admits', () => {
		expect(ts.build.exportSpecifier({ name: 'class', alias: 'enum' }).$render!()).toBe('class as enum');
		expect(ts.build.exportSpecifiers('a', 'class').$render!()).toBe('a, class');
		expect(ts.build.memberExpression({ object: 'a', operator: '.', property: 'class' } as never).$render!()).toBe('a.class');
		expect(ts.build.qualifiedIdentifier({ qualifier: 'a', name: 'for' } as never).$render!()).toBe('a.for');
		expect(ts.build.throwStatement(true as never).$render!()).toBe('throw true;');
	});
});
