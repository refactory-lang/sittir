import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(go, { api: 'portable' }));

type Statement = { readonly values?: readonly unknown[] };
const file = (body: string): string => `package p\n\nfunc f() {\n\t${body}\n}\n`;
const statementOf = (body: string): Statement => (engine.parse(file(body)).statements![0]! as unknown as { readonly statements: readonly Statement[] }).statements[0]!;
const rebuilt = (source: string): string => engine.render(engine.build.file(engine.parse(source))).toString();

describe('new and make take what any call takes', () => {
	it.each([
		['x := new(42)', { $path: 'expression.call', callee: 'new', arguments: [{ $path: 'literal.number.integer', $value: 42 }] }],
		['x := new(f(y))', { $path: 'expression.call', callee: 'new', arguments: [{ $path: 'expression.call', callee: 'f', arguments: ['y'] }] }],
		['x := make(5)', { $path: 'expression.call', callee: 'make', arguments: [{ $path: 'literal.number.integer', $value: 5 }] }]
	])('%s', (body, value) => {
		expect(statementOf(body).values).toMatchObject([value]);
		expect(rebuilt(file(body))).toBe(file(body));
	});

	it.each(['x := new(T)', 'x := new(a.T)', 'x := make([]int, 5)', 'new, err := g()', 'x := new(b, c...)'])('%s', (body) => {
		expect(rebuilt(file(body))).toBe(file(body));
	});

	it('a type stays the type to allocate', () => {
		expect(statementOf('x := new(T)').values).toEqual([{ $path: 'expression.call', callee: 'new', arguments: ['T'] }]);
	});
});

describe('a method takes type parameters, as a function does', () => {
	const source = 'package p\n\nfunc (r T) m[A any](a A) {}\n';

	it('reads and builds them', () => {
		expect(engine.parse(source).statements![0]).toMatchObject({ $path: 'declaration.member.method.private', typeParameters: [{ names: ['A'], bounds: ['any'] }] });
		expect(rebuilt(source)).toBe(source);
	});
});

describe('the first part of an if or a switch may be empty', () => {
	it.each([
		['if ; x {\n\t}', 'if x {\n\t}'],
		['switch ; x {\n\t}', 'switch x {\n\t}'],
		['switch ; y := x.(type) {\n\t}', 'switch y := x.(type) {\n\t}']
	])('%s', (body) => {
		expect(() => engine.parse(file(body), { errors: 'throw' })).not.toThrow();
	});
});

it("a rune has no escaped double quote: `'\\\"'` is an error, as in the compiler", () => {
	expect(() => engine.parse(file(`x := '\\"'`), { errors: 'throw' })).toThrow();
	expect(() => engine.parse(file('x := "\\""'), { errors: 'throw' })).not.toThrow();
});
