import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage })) })));

describe.each(engines)('a config given alone to a list builder ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('is an item when its tag names another kind', () => {
		expect(String(build.arguments({ $type: kinds.Array, elements: ['a', 'b'] }))).toBe('([a, b])');
		expect(String(build.switchDefault({ $type: kinds.StatementBlock, statements: [] }))).toBe(String(build.switchDefault(build.statementBlock())));
	});

	it("is the list when it has no tag, or the list's own", () => {
		expect(String(build.arguments({ elements: ['a', 'b'] }))).toBe('(a, b)');
		expect(String(build.array({ $type: kinds.Array, elements: ['a', 'b'] }))).toBe('[a, b]');
	});
});

describe.each(engines)("an item's own config among a list's items ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('needs no tag where the list holds one kind, though it takes the text of that kind too', () => {
		expect(String(build.exportClause({ name: 'a', alias: 'b' }))).toBe('{ a as b }');
		expect(String(build.exportClause(['a', { name: 'b' }]))).toBe('{ a, b }');
		expect(String(build.exportSpecifiers('a', { name: 'b' }))).toBe('a, b');
		expect(String(build.exportClause({ exportSpecifiers: [{ name: 'a' }] }))).toBe('{ a }');
	});

	it('asks for a tag when its keys are not those of the kind', () => {
		// @ts-expect-error a string's config is not an export specifier's
		expect(() => build.exportSpecifiers({ content: 'a' })).toThrow(/a bag in this list needs a \$type tag naming one of \[export_specifier, string_double, string_single\]/);
		expect(String(build.exportSpecifiers({ $type: kinds.ExportSpecifier, name: 'a' }))).toBe('a');
	});
});

describe.each(engines)('a hole in a list that has them ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('is null, as an argument, in an array and in a config', () => {
		expect(String(build.array('a', null, 'b'))).toBe('[a,, b]');
		expect(String(build.arguments(['a', null, 'b']))).toBe('(a,, b)');
		expect(String(build.arrayPattern({ elements: ['a', null, 'b'] }))).toBe('[a,, b]');
		expect(String(build.newExpression({ function: 'a', arguments: ['b', null, 'c'] }))).toBe('new a(b,, c)');
		expect(String(build.newExpression({ function: 'a', arguments: { elements: ['b', null, 'c'] } }))).toBe('new a(b,, c)');
	});

	it('is never undefined, and a list without holes takes neither', () => {
		// @ts-expect-error a hole is written null
		expect(() => build.array('a', undefined, 'b')).toThrow('a hole is null, never undefined');
		// @ts-expect-error the content of an object type has no holes
		void (() => build.objectTypeContent(build.propertySignature({ name: 'a' }), undefined));
		// @ts-expect-error nor written null
		void (() => build.objectTypeContent(build.propertySignature({ name: 'a' }), null));
	});
});
