import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';
import type { portableBuild } from '../src/portable/build.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const qualified = (...names: readonly string[]): Read => {
	const [name, ...before] = [...names].reverse();
	return { $path: 'identifier.qualified', name, ...(before.length > 0 ? { qualifier: qualified(...before.reverse()) } : {}) };
};
const dotted = (...names: readonly string[]): string | Read => (names.length === 1 ? names[0]! : qualified(...names));
const call = (callee: unknown, ...args: readonly unknown[]) => ({ $path: 'expression.call', callee, arguments: args });

const NAMED = [
	['@a', { path: dotted('a') }],
	['@a.b', { path: dotted('a', 'b') }],
	['@a.b.c', { path: dotted('a', 'b', 'c') }],
	['@a()', { path: dotted('a'), arguments: [] }],
	['@a.b(x)', { path: dotted('a', 'b'), arguments: ['x'] }],
	['@a.b(x=1, *y)', { path: dotted('a', 'b'), arguments: [{ $path: 'argument.named' }, { $path: 'element.spread' }] }],
	['@print', { path: dotted('print') }],
	['@match.case(1)', { path: dotted('match', 'case'), arguments: [{ $path: 'literal.number.integer', $value: 1 }] }]
] as const;

const EXPRESSIONS = [
	['@a.b[0]', { $path: 'expression.subscript', object: { $path: 'expression.member', object: 'a', property: 'b' } }],
	['@a(x).b', { $path: 'expression.member', property: 'b' }],
	['@a(x)(y)', { ...call(call('a', 'x'), 'y') }],
	['@a(x for x in y)', { $path: 'expression.call', callee: 'a' }],
	['@(a)', { $path: 'expression.parenthesized', expression: 'a' }],
	['@a if b else c', { $path: 'expression.conditional' }],
	['@a + b', { $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' }]
] as const;

export const decorated: Parameters<typeof portableBuild.statement.if>[0] = {
	$path: 'statement.if',
	condition: 'x',
	statements: [
		{
			$path: 'declaration.function',
			name: 'f',
			parameters: [],
			statements: ['pass'],
			attributes: [
				{ $path: 'attribute', path: 'a', arguments: ['x'] },
				{ $path: 'attribute', expression: { $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' } }
			]
		}
	]
};

describe.each(['object', 'arena'] as const)('a decorator is an attribute, in %s storage', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(python, { api: 'strict', nodeStorage }));
	const runtime = await portableOn(engine);
	const render = (node: unknown): string => String(runtime.engine.render(node as never));
	const read = (source: string): Read => runtime.read(runtime.engine.parse(source)) as unknown as Read;
	const attributeOf = (decorator: string): Read => {
		const [declaration] = read(`${decorator}\ndef f():\n    pass\n`).statements as readonly Read[];
		expect(declaration!.$path).toBe('declaration.function');
		expect(declaration!.attributes).toHaveLength(1);
		return (declaration!.attributes as readonly Read[])[0]!;
	};
	const back = (decorator: string): string => render(runtime.build(read(`${decorator}\ndef f():\n    pass\n`) as never));

	it.each(NAMED)('reads %j as a name, with its arguments beside it', (decorator, attribute) => {
		const got = attributeOf(decorator);
		expect(got).toMatchObject({ $path: 'attribute', ...attribute });
		expect(got).not.toHaveProperty('expression');
		if (!('arguments' in attribute)) expect(got.arguments).toBeUndefined();
		expect(back(decorator)).toBe(`${decorator}\ndef f():\n    pass\n`);
	});

	it.each(EXPRESSIONS)('reads %j as an expression', (decorator, expression) => {
		const got = attributeOf(decorator);
		expect(got).toMatchObject({ $path: 'attribute', expression });
		expect(got.path).toBeUndefined();
	});

	it('builds a name, and any expression', () => {
		expect(render(runtime.build(decorated as never))).toBe('if x:\n    @a(x)\n    @a + b\n    def f():\n        pass\n');
	});

	it.each([
		['@x.staticmethod', dotted('x', 'staticmethod')],
		['@foo.override', dotted('foo', 'override')],
		['@Base.x.setter', dotted('Base', 'x', 'setter')],
		['@property()', dotted('property')],
		['@staticmethod(f)', dotted('staticmethod')]
	])('keeps %j, which only looks like a fact, as an attribute', (decorator, path) => {
		const source = `class A:\n    ${decorator}\n    def x(self, v):\n        pass\n`;
		const [type] = read(source).statements as readonly Read[];
		const [member] = type!.members as readonly Read[];
		expect(member).toMatchObject({ $path: 'declaration.member.method', attributes: [{ $path: 'attribute', path }] });
		expect(member).not.toHaveProperty('$modifiers');
		expect(render(runtime.build(read(source) as never))).toBe(source);
	});
});

describe('a low-level decorator has a form for a plain name, a called one and any other expression', async () => {
	const loose = await sharedEngine(() => createEngine(python));
	const { build } = loose;
	const definition = build.functionDefinition({ name: 'f', parameters: [], body: build.suite.inline('pass') });

	it('takes a bare name as the plain form', () => {
		expect(String(build.decoratedDefinition({ decorators: ['a'], definition }))).toBe('@a\ndef f(): pass\n');
		expect(String(build.decoratedDefinition({ decorators: [build.identifier('a')], definition }))).toBe('@a\ndef f(): pass\n');
		expect(String(build.decoratedDefinition({ decorators: [build.dottedName({ qualifier: build.dottedName({ name: 'a' }), name: 'b' })], definition }))).toBe('@a.b\ndef f(): pass\n');
	});

	it('builds each form by its own builder', () => {
		const sum = build.binaryOperator({ left: 'a', operator: '+', right: 'b' });
		const decorators = [build.decorator.plain('a'), build.decorator.call({ path: 'a', arguments: [] }), build.decorator.expression(sum)] as const;
		expect(String(build.decoratedDefinition({ decorators, definition }))).toBe('@a\n@a()\n@a + b\ndef f(): pass\n');
	});

	it('takes any other expression bare too, since every form writes the same @', () => {
		const sum = build.binaryOperator({ left: 'a', operator: '+', right: 'b' });
		const call = build.call({ callee: 'a', arguments: ['b'] });
		expect(String(build.decoratedDefinition({ decorators: [sum, call], definition }))).toBe('@a + b\n@a(b)\ndef f(): pass\n');
	});

	it('refuses an expression at the decorator itself, whose plain form holds a name', () => {
		const sum = build.binaryOperator({ left: 'a', operator: '+', right: 'b' });
		// @ts-expect-error -- the plain form takes names; an expression has a form of its own
		expect(() => String(build.decorator(sum))).toThrow();
	});
});
