import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';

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
		expect(() => build.exportSpecifiers({ content: 'a' })).toThrow('ExportSpecifiers.items: takes a $type tag, or a config with the key name, not {"content":"a"}');
		expect(String(build.exportSpecifiers({ $type: kinds.ExportSpecifier, name: 'a' }))).toBe('a');
	});
});

describe.each(engines)('a hole in a list that has them ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('is null, as an argument, in an array and in a config', () => {
		expect(String(build.array('a', null, 'b'))).toBe('[a,, b]');
		expect(String(build.arguments(['a', null, 'b']))).toBe('(a,, b)');
		expect(String(build.arrayPattern({ elements: ['a', null, 'b'] }))).toBe('[a,, b]');
		expect(String(build.newExpression({ callee: 'a', arguments: ['b', null, 'c'] }))).toBe('new a(b,, c)');
		expect(String(build.newExpression({ callee: 'a', arguments: { elements: ['b', null, 'c'] } }))).toBe('new a(b,, c)');
	});

	it('read from a parse builds the text again', () => {
		for (const text of ['[,a]', '[a,,b]', '[a,,]', '[,]']) {
			const parsed = engine.parse(`${text};`).$query().$descendants.find((node) => typeof node === 'object' && typescript.is.array(node)) as T.Array.Parsed;
			expect(parsed.elements()).toContain(null);
			expect(String(build.array(...parsed.elements())).replaceAll(' ', '')).toBe(text);
		}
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

describe.each(engines)('an array where one of several forms goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('is the names in braces after an import', () => {
		const names = [build.importSpecifier.name({ name: 'a' }), build.importSpecifier.name({ name: 'b' })];
		const clause = build.importClause({ content: names });
		expect(clause.content()).toMatchObject({ $type: kinds.NamedImports });
		expect(String(clause)).toBe('{ a, b }');
	});

	it('is refused where a class takes what it extends or what it implements', () => {
		// @ts-expect-error the array says neither
		expect(() => build.classDeclaration({ name: 'A', heritage: ['B'], body: [] })).toThrow('ClassHeritage.content: takes class_heritage_extends_clause, implements_clause, not ["B"]');
		expect(String(build.classDeclaration({ name: 'A', heritage: build.implementsClause('B'), body: [] }))).toContain('class A implements B');
	});

	it('is the list itself when the list is all it holds', () => {
		expect(String(build.newExpression({ callee: 'a', arguments: [build.arguments('b')] as never }))).toBe('new a(b)');
	});
});
