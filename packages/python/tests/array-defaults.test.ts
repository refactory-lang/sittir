import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

describe.each(engines)('an array where a suite goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('is the block of its statements', () => {
		const statements = [build.returnStatement('a'), build.returnStatement('b')];
		for (const given of [[], statements.slice(0, 1), statements]) {
			const loop = build.whileStatement({ condition: 'x', body: given });
			expect(loop.body().$type).toBe(kinds.SuiteBlock);
			expect(String(loop)).toBe(String(build.whileStatement({ condition: 'x', body: build.suiteBlock(...given) })));
		}
	});

	it("is the class's own block in a class", () => {
		const made = build.classDefinition({ name: 'A', body: [build.returnStatement('a')] });
		expect(made.body().$type).toBe(kinds.SuiteBlockClassDeclaration);
		expect(String(made)).toBe('class A:\n    return a\n');
	});

	it('takes a text that is one leaf of a statement, and refuses any other text', () => {
		const loop = build.whileStatement({ condition: 'x', body: 'break' });
		expect(loop.body().$type).toBe(kinds.SuiteInline);
		expect(String(loop)).toBe('while x: break\n');
		expect(() => build.whileStatement({ condition: 'x', body: 'f()' })).toThrow('WhileStatement.body: takes _suite, not "f()"');
	});
});

describe.each(engines)("the alternative of an if ($nodeStorage storage)", ({ engine }) => {
	const { build } = engine;
	const branch = { condition: 'a', consequence: [build.returnStatement('b')] };

	it('is its else for a statement, a text and an array, and an elif only by name', () => {
		const one = build.assignment.untyped({ left: 'x', right: 'y' });
		const elseOf = (body: string) => `if a:\n    return b\nelse:${body}\n`;
		expect(String(build.ifStatement({ ...branch, alternative: build.returnStatement('c') }))).toBe(elseOf(' return c'));
		expect(String(build.ifStatement({ ...branch, alternative: 'c' }))).toBe(elseOf(' c'));
		expect(String(build.ifStatement({ ...branch, alternative: [one, one] }))).toBe(elseOf('\n    x = y\n    x = y'));
		expect(String(build.ifStatement({ ...branch, alternative: build.elifClause(branch) }))).toBe('if a:\n    return b\nelif a:\n    return b\n');
	});
});

describe.each(engines)("an array where a call's arguments go ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('is the argument list of its items', () => {
		for (const given of [[], ['a'], ['a', 'b']]) {
			const call = build.call({ callee: 'f', arguments: given });
			expect(call.arguments().$type).toBe(kinds.ArgumentList);
			expect(String(call)).toBe(`f(${given.join(', ')})`);
		}
	});

	it('leaves a generator expression what it is', () => {
		const call = engine.parse('f(a for a in b)\n').$query().$descendants.find((node) => typeof node === 'object' && python.is.call(node)) as T.Call.Parsed;
		expect(String(build.call({ callee: 'g', arguments: call.arguments() }))).toBe('g(a for a in b)');
	});
});

describe.each(engines)('an array where a name or a tuple of names goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('is the tuple of its names, and text is still the name', () => {
		const parameter = build.defaultParameter({ name: ['x', 'y'], default: 'v' });
		expect(parameter.name()).toMatchObject({ $type: kinds.TuplePattern });
		expect(String(parameter)).toBe('(x, y)=v');
		expect(String(build.defaultParameter({ name: 'x', default: 'v' }))).toBe('x=v');
	});
});

describe.each(engines)('an array where one type goes ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;
	const rest = { name: 'f', parameters: [], body: [build.returnStatement('a')] } as const;

	it('is no list, and so is refused', () => {
		// @ts-expect-error one type goes here, not a list
		expect(() => build.functionDefinition({ ...rest, returnType: ['a'] })).toThrow(/^Type\.content: takes .*, not \["a"\]$/);
		// @ts-expect-error the same with two
		expect(() => build.functionDefinition({ ...rest, returnType: ['a', 'b'] })).toThrow(/^Type\.content: takes .*, not \["a","b"\]$/);
	});

	it('is a union of types when built as one', () => {
		expect(String(build.functionDefinition({ ...rest, returnType: build.unionType('a', 'b') }))).toContain('-> a | b:');
	});

	it('is refused where an except clause takes one exception or a list of them', () => {
		// @ts-expect-error an exception goes here, or a list built as one
		expect(() => build.exceptClause({ exception: ['A', 'B'], body: rest.body })).toThrow('ExceptClauseException.content: takes except_clause_exception_named, except_clause_exception_list, not ["A","B"]');
	});
});

describe.each(engines)('an array where an else clause goes ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it("is the block of the clause's statements, as in the loop's own body", () => {
		const statements = [build.returnStatement('a'), build.returnStatement('b')];
		const loop = build.whileStatement({ condition: 'x', body: statements, alternative: statements });
		expect(String(loop)).toBe(String(build.whileStatement({ condition: 'x', body: build.suiteBlock(...statements), alternative: build.elseClause(build.suiteBlock(...statements)) })));
	});
});

describe.each(engines)("an array where a with statement's resources go ($nodeStorage storage)", ({ engine }) => {
	const { build } = engine;
	const body = [build.returnStatement('z')];
	const a = build.withItem('a');
	const b = build.withItem({ $type: engine.kinds.AsPattern, expression: 'b', alias: 'c' });

	it('takes each resource as its node or as what the node holds', () => {
		for (const resources of [[a, b], [a, 'b'], ['a']] as const) {
			expect(String(build.withStatement({ resources, body }))).toBe(String(build.withStatement({ resources: build.withClauseBare({ items: resources }), body })));
		}
		expect(String(build.withStatement({ resources: [a, b], body }))).toBe('with a, b as c:\n    return z\n');
	});
});

describe.each(engines)("an array as an item that is a kind of one child ($nodeStorage storage)", ({ engine }) => {
	const { build } = engine;

	it('is refused, not cut short', () => {
		expect(() => build.withClauseBare(['a', 'b'] as never, ['c'] as never)).toThrow('WithItem.value: takes expression, not ["a","b"]');
		expect(() => build.withClauseBare([['a', 'b']] as never)).toThrow('WithItem.value: takes expression, not ["a","b"]');
	});
});
