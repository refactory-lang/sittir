import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const REFUSED: Readonly<Record<string, string>> = {
	FunctionDeclaration: 'go builds no declaration.function.private',
	TypeSwitchStatement: 'go builds no statement.switch',
	VarSpec: 'go builds no declaration.variable.private'
};

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('a Go node that holds a type, in %s storage', (_, engine) => {
	it.each([
		['a function', 'func f(x int) int { return x }', 'FunctionDeclaration'],
		['a parameter', 'func f(x int) {}', 'ParameterDeclaration'],
		['a generic type', 'var x List[int]', 'GenericType'],
		['a type switch', 'func f(x any) { switch y := x.(type) { case int: _ = y } }', 'TypeSwitchStatement'],
		['a typed variable', 'var x int', 'VarSpec']
	])('%s reads, and rebuilds its text or is refused', async (_, source, kind) => {
		const runtime = await portableOn(engine);
		const parsed = engine.parse(`package p\n${source}\n`);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>)[kind] as never)][0]!;
		const read = runtime.read(node);
		expect(withoutSpace(runtime.rebuilt(read))).toBe(withoutSpace(REFUSED[kind] ?? String(node)));
	});

	it('reads a predeclared type name as an identifier', async () => {
		const runtime = await portableOn(engine);
		const parsed = engine.parse('package p\nfunc f(x int) {}\n');
		const parameter = [...parsed.$query().$descendants.ofType(engine.kinds.ParameterDeclaration)][0]!;
		expect((runtime.read(parameter) as { readonly type?: unknown }).type).toBe('int');
	});
});

describe.each(Object.entries(engines))('an array type and a slice type, in %s storage', (_, engine) => {
	it.each([
		['var x [3]int', 'ArrayType', { $path: 'type.expression.collection.list.sized', element: 'int', length: { $path: 'literal.number.integer' } }],
		['var x []int', 'SliceType', { $path: 'type.expression.collection.list', element: 'int' }]
	])('%s reads its length where the source writes one', async (source, kind, expected) => {
		const { read } = await portableOn(engine);
		const node = [...engine.parse(`package p\n${source}\n`).$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>)[kind] as never)][0]!;
		const found = read(node);
		expect(found).toMatchObject(expected);
		expect(Object.keys(found as object).includes('length')).toBe('length' in expected);
	});
});

describe.each(Object.entries(engines))('a tilde term, in %s storage', (_, engine) => {
	const textsOf = (source: string, kind: string): string[] => {
		const id = (engine.kinds as unknown as Record<string, number>)[kind] as never;
		return [...engine.parse(`package p\n${source}\n`).$query().$descendants.ofType(id)].map(String);
	};

	it.each([['~pkg.List[int]'], ['~List[int]']])('%s applies the tilde to the instantiated type', (term) => {
		const source = `type C interface { ${term} }`;
		expect(textsOf(source, 'NegatedType')).toEqual([term]);
		expect(textsOf(source, 'GenericType')).toEqual([term.slice(1)]);
	});

	it.each([
		['type C interface { ~int | ~[]byte }'],
		['type Number interface { ~int | ~float64 }'],
		['var x List[int]'],
		['var x pkg.List[int]']
	])('%s still parses', (source) => {
		expect(engine.parse(`package p\n${source}\n`).$errors).toHaveLength(0);
	});
});

describe("go's function literal is a declaration too, by its alias", () => {
	it('func() {} is the function expression and the alias of it', async () => {
		using engine = await createEngine(language);
		using portable = await createEngine(language, { api: 'portable' });
		const is = portable.is as unknown as Record<string, Record<string, (node: unknown) => boolean>>;
		const literal = [...engine.parse('package p\nvar f = func() {}\n').$query().$descendants.ofType(engine.kinds.FuncLiteral)][0]!;
		expect(is.expression!.function!(literal)).toBe(true);
		expect(is.declaration!.function_expression!(literal)).toBe(true);
	});
});

describe.each(Object.entries(engines))('a value no path claims, in %s storage', (_, engine) => {
	it('reads as its node inside an import, which no builder builds yet', async () => {
		const runtime = await portableOn(engine);
		const declaration = [...engine.parse('package p\nimport (\n\t"a"\n)\n').$query().$descendants.ofType(engine.kinds.ImportDeclaration)][0]!;
		const read = runtime.read(declaration) as { readonly content?: { readonly $type?: number } };
		expect(read.content?.$type).toBe(engine.kinds.ImportSpecListGroup);
		expect(runtime.rebuilt(read)).toBe('go builds no statement.import');
	});
});
