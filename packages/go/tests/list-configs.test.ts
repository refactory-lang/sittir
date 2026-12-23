import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import go from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { nodeStorage })) })));

describe.each(engines)('a list given as a config ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('keeps every item it holds', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: 'int' });
		const list = build.fieldDeclarations(field);
		expect(String(list)).toContain('i int');
		expect(String(build.fieldDeclarationList({ fieldDeclarations: { $type: kinds.FieldDeclarations, items: [field] } }))).toBe('{ i int }');
	});
});

describe.each(engines)("one item's tagged config where a slot holds a list ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('builds what the item given as a node builds', () => {
		expect(String(build.returnStatement({ $type: kinds.BinaryExpression, left: 'a', operator: '+', right: 'b' }))).toBe('return a + b');
		expect(String(build.returnStatement(build.binaryExpression({ left: 'a', operator: '+', right: 'b' })))).toBe('return a + b');
	});

	it('is refused when the list does not hold its kind', () => {
		// @ts-expect-error a return holds no statement
		expect(() => build.returnStatement({ $type: kinds.IncStatement, expression: 'a' })).toThrow(/is not a kind id of/);
	});
});

describe.each(engines)("a group given under its own key, without a tag ($nodeStorage storage)", ({ engine }) => {
	const { build } = engine;

	it('builds what the group given as the argument builds', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: 'int' });
		const group = { fieldDeclarations: [field] } as const;
		expect(String(build.fieldDeclarationList({ fieldDeclarationListGroup: group }))).toBe(String(build.fieldDeclarationList(group)));
		expect(String(build.structType({ fieldDeclarationListGroup: group }))).toBe('struct { i int }');
		const specs = { importSpecs: [{ path: build.rawStringLiteral('fmt') }] } as const;
		expect(String(build.importSpecList({ importSpecListGroup: specs }))).toBe(String(build.importSpecList(specs)));
	});
});
