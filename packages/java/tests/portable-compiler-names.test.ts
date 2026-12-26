import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';

type Read = { readonly $path?: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const readsAt = (value: unknown, path: string, found: Read[] = []): Read[] => {
	if (Array.isArray(value)) for (const item of value) readsAt(item, path, found);
	else if (value !== null && typeof value === 'object' && !('$type' in value)) {
		if ((value as Read).$path === path) found.push(value as Read);
		for (const member of Object.values(value)) readsAt(member, path, found);
	}
	return found;
};
const nodesIn = (value: unknown): unknown[] => {
	if (Array.isArray(value)) return value.flatMap(nodesIn);
	if (value === null || typeof value !== 'object') return [];
	return '$type' in value ? [value] : Object.values(value).flatMap(nodesIn);
};

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const inMethod = (statement: string): string => `class A { Object f() { ${statement} } }\n`;
const inClass = (member: string): string => `class A { ${member} }\n`;
const asValue = (expression: string): string => inClass(`Object o = ${expression};`);
const integer = ($value: number) => ({ $path: 'literal.number.integer', $value });
const call = (callee: string, ...args: readonly unknown[]) => ({ $path: 'expression.call', callee, arguments: args });
const dimension = { $path: 'type.element.dimension', attributes: [] };
const attribute = { $path: 'attribute', path: 'X' };

const escape = ($value: string) => ({ $path: 'literal.string.escape', $value });

const rows: [source: string, path: string, read: Record<string, unknown>, gone?: string[]][] = [
	[inMethod('m(x);'), 'expression.call', { callee: 'm', arguments: ['x'] }, ['function']],
	[inMethod('o.m(x);'), 'expression.call.member', { callee: { $path: 'expression.member', object: 'o', property: 'm' } }, ['function']],
	[inMethod('return Foo::bar;'), 'expression.member_reference', { object: 'Foo', method: 'bar' }, ['name']],
	[inMethod('return ArrayList::new;'), 'expression.member_reference', { object: 'ArrayList', method: 'new' }, ['name']],
	[inMethod('java.util.List<String> x = null;'), 'type.expression.instantiation', { type: { $path: 'identifier.qualified', name: 'List' }, typeArguments: ['String'] }, ['name']],

	[inMethod('for (;;) { g(); }'), 'statement.loop.counted', { initializers: [], increments: [], statements: [call('g')] }],
	[inMethod('for (; a;) {}'), 'statement.loop.counted', { initializers: [], condition: 'a', increments: [], statements: [] }],
	[inMethod('for (i = 0, g();; i++, --j) {}'), 'statement.loop.counted', { initializers: [{ $path: 'expression.assignment', left: 'i', right: integer(0) }, call('g')], increments: [{ $path: 'expression.update.increment', argument: 'i' }, { $path: 'expression.update.decrement', $modifiers: ['prefix'], argument: 'j' }] }],
	[inMethod('for (int i = 0, j = 1; i < j;) {}'), 'statement.loop.counted', { initializers: [{ $path: 'declaration.variable', type: 'int', declarators: [{ name: 'i', value: integer(0) }, { name: 'j', value: integer(1) }] }] }],
	[inMethod('for (final String s : ss) { g(s); }'), 'statement.loop.for_each', { target: { $path: 'declaration.variable.constant', type: 'String', name: 's' }, iterable: 'ss', statements: [call('g', 's')] }],
	[inMethod('do { g(); } while (a);'), 'statement.loop.do_while', { condition: { $path: 'expression.parenthesized', expression: 'a' }, statements: [call('g')] }],

	[inMethod('switch (x) { case 1: g(); break; default: h(); }'), 'statement.switch', { value: 'x', cases: [{ $path: 'clause.case.switch', labels: [integer(1)], statements: [call('g'), { $path: 'statement.break' }] }, { $path: 'clause.case.switch', labels: ['default'], statements: [call('h')] }] }],
	[inMethod('switch (x) { case null, default -> {} }'), 'clause.case.switch.rule', { labels: [{ $path: 'literal.null' }, 'default'], statements: [] }],
	[inMethod('switch (x) { case A a when b -> { return; } default -> g(); }'), 'statement.switch', { cases: [{ $path: 'clause.case.switch.rule', labels: [{ $path: 'pattern.declaration.variable', type: 'A', name: 'a' }], guard: 'b', statements: [{ $path: 'statement.return' }] }, { $path: 'clause.case.switch.rule', labels: ['default'], statements: [call('g')] }] }],
	[inMethod('return switch (x) { case 1, 2 -> 3; case 4 -> throw e; default -> { yield 5; } };'), 'expression.switch', { value: 'x', cases: [{ labels: [integer(1), integer(2)], body: integer(3) }, { labels: [integer(4)], statements: [{ $path: 'statement.throw', expression: 'e' }] }, { labels: ['default'], statements: [{ $path: 'statement.break', expression: integer(5) }] }] }],

	[inMethod('try (R r = g(); s) {} catch (final A | B e) { h(); } finally { k(); }'), 'statement.resource', { resources: [{ $path: 'declaration.variable', type: 'R', name: 'r', value: call('g') }, 's'], handlers: [{ $path: 'clause.catch', $modifiers: ['final'], name: 'e', type: { $path: 'type.expression.binary.logical.or', types: ['A', 'B'] }, statements: [call('h')] }], finalizer: [call('k')] }],
	[inMethod('try {} catch (A e) {}'), 'statement.try', { handlers: [{ name: 'e', type: 'A' }], statements: [] }],
	[inMethod('synchronized (this) { g(); }'), 'statement.lock', { value: 'this', statements: [call('g')] }],
	[inMethod('assert a : "b";'), 'statement.assert', { condition: 'a', message: { $path: 'literal.string', elements: ['b'] } }],

	[inClass('native int f();'), 'declaration.member.method.signature', { extern: 'native', returnType: 'int', name: 'f', parameters: [], thrown: [] }],
	[inClass('public native void f();'), 'declaration.member.method.signature.public', { extern: 'native', returnType: 'void', name: 'f' }],
	[inClass('protected native void f();'), 'declaration.member.method.signature.protected', { extern: 'native', returnType: 'void', name: 'f' }],
	[inClass('private native void f();'), 'declaration.member.method.signature.private', { extern: 'native', returnType: 'void', name: 'f' }],
	[inClass('static native void f();'), 'declaration.member.method.signature.static', { extern: 'native', returnType: 'void', name: 'f' }],
	[inClass('public static native void f();'), 'declaration.member.method.signature.static.public', { extern: 'native', returnType: 'void', name: 'f' }],
	[inClass('protected static native void f();'), 'declaration.member.method.signature.static.protected', { extern: 'native', returnType: 'void', name: 'f' }],
	[inClass('private static native void f();'), 'declaration.member.method.signature.static.private', { extern: 'native', returnType: 'void', name: 'f' }],
	[inClass('@X public native void f();'), 'declaration.member.method.signature.public', { extern: 'native', attributes: [{ $path: 'attribute' }] }],
	[inClass('abstract void f() throws E, F;'), 'declaration.member.method.signature.abstract', { name: 'f', thrown: ['E', 'F'] }],
	[inClass('public static <T extends A & B> T f(T t, final int... xs) { return t; }'), 'declaration.member.method.static.public', { typeParameters: [{ $path: 'declaration.type_parameter', name: 'T', bounds: ['A', 'B'] }], parameters: [{ $path: 'declaration.parameter', type: 'T', name: 't' }, { $path: 'declaration.parameter.variadic.constant', type: 'int', name: 'xs' }] }],
	[inClass('void f(A this, int x) {}'), 'declaration.member.method', { receiver: { $path: 'declaration.parameter.receiver', type: 'A' }, parameters: [{ name: 'x' }] }],
	[inClass('A(int x) { this(x, 1); }'), 'declaration.member.constructor', { name: 'A', statements: [call('this', 'x', integer(1))] }],
	[inClass('A(B b) { b.<T>super(1); }'), 'expression.call.member', { callee: { $path: 'expression.member', object: 'b', property: 'super' }, typeArguments: ['T'], arguments: [integer(1)] }],
	[inClass('static { g(); } { h(); }'), 'declaration.type.class', { members: [{ $path: 'declaration.member.static_block', statements: [call('g')] }, { $path: 'statement.block', statements: [call('h')] }] }],
	[inClass('final int a = 1, b[] = null;'), 'declaration.member.field', { $modifiers: ['readonly'], type: 'int', declarators: [{ name: 'a', value: integer(1), dimensions: [] }, { name: 'b', value: { $path: 'literal.null' }, dimensions: [dimension] }] }],

	['enum E { A }\n', 'declaration.type.enum', { name: 'E', implements: [], members: [{ $path: 'declaration.member.enum_member', name: 'A' }] }],
	['enum E implements I { @X A(1), B { void f() {} }; int x; }\n', 'declaration.type.enum', { implements: ['I'], members: [{ $path: 'declaration.member.enum_member', name: 'A', arguments: [integer(1)], attributes: [attribute] }, { $path: 'declaration.member.enum_member', name: 'B', members: [{ $path: 'declaration.member.method', name: 'f' }] }, { $path: 'declaration.member.field', type: 'int' }] }],
	['public sealed interface I<T> extends A, B permits C, D { int X = 1; void f(); default int g() { return 1; } }\n', 'declaration.type.interface.public', { $modifiers: ['sealed'], extends: ['A', 'B'], permitting: ['C', 'D'], members: [{ $path: 'declaration.constant', type: 'int' }, { $path: 'declaration.member.method.signature', name: 'f' }, { $path: 'declaration.member.method', $modifiers: ['default'], name: 'g' }] }],
	['@interface A { int x() default 1; String[] y(); }\n', 'declaration.type.interface.annotation', { members: [{ $path: 'declaration.member.method.signature', returnType: 'int', name: 'x', defaultValue: integer(1) }, { $path: 'declaration.member.method.signature', returnType: { $path: 'type.expression.collection.list', element: 'String' }, name: 'y' }] }],
	['record R<T>(@X int x, T... ys) implements I { R { g(); } static int z; }\n', 'declaration.type.class.record', { implements: ['I'], parameters: [{ $path: 'declaration.parameter', name: 'x', attributes: [attribute] }, { $path: 'declaration.parameter.variadic', type: 'T', name: 'ys' }], members: [{ $path: 'declaration.member.constructor.compact', name: 'R', statements: [call('g')] }, { $path: 'declaration.member.field', $modifiers: ['static'] }] }],
	['open module a.b { requires transitive static c; exports p to q, r; uses S; provides T with U, V; opens w; }\n', 'declaration.module', { $modifiers: ['reflective'], statements: [{ $path: 'clause.module.requires', $modifiers: ['transitive', 'static'], module: 'c' }, { $path: 'clause.module.exports', package: 'p', modules: ['q', 'r'] }, { $path: 'clause.module.uses', service: 'S' }, { $path: 'clause.module.provides', service: 'T', providers: ['U', 'V'] }, { $path: 'clause.module.opens' }] }],

	[asValue('(int a, final B b) -> { return a; }'), 'expression.lambda', { parameters: [{ $path: 'declaration.parameter', type: 'int', name: 'a' }, { $path: 'declaration.parameter.constant', type: 'B', name: 'b' }], statements: [{ $path: 'statement.return', expression: 'a' }] }],
	[asValue('(a, b) -> a'), 'expression.lambda', { parameters: ['a', 'b'], body: 'a' }],
	[asValue('a -> a'), 'expression.lambda', { parameters: 'a', body: 'a' }],
	[asValue('() -> {}'), 'expression.lambda', { parameters: [], statements: [] }],
	[asValue('new T<>(1) { int x; }'), 'expression.call.construct', { callee: { $path: 'type.expression.instantiation', type: 'T', typeArguments: [] }, arguments: [integer(1)], members: [{ $path: 'declaration.member.field' }] }],
	[asValue('a.new B()'), 'expression.call.construct', { object: 'a', callee: 'B', arguments: [] }],
	[asValue('(A & B) x'), 'expression.cast', { type: { $path: 'type.expression.binary.logical.and', types: ['A', 'B'] }, expression: 'x' }],
	[asValue('a ? b : c'), 'expression.conditional', { condition: 'a', consequence: 'b', alternative: 'c' }],
	[asValue('a[0]'), 'expression.subscript', { object: 'a', index: integer(0) }],
	[asValue('new int[3][]'), 'expression.collection.list', { type: 'int', lengths: [integer(3)], dimensions: [dimension] }],
	[asValue('new int[][] { { 1 }, {} }'), 'expression.collection.list', { type: 'int', dimensions: [dimension, dimension], elements: [{ elements: [integer(1)] }, { elements: [] }] }],
	[asValue('"a\\n"'), 'literal.string', { elements: ['a', { $path: 'literal.string.escape', $value: 'n' }] }],

	[inClass('Map<String, ? extends List<? super T>> m;'), 'type.wildcard', { upperBound: { $path: 'type.expression.instantiation', type: 'List', typeArguments: [{ $path: 'type.wildcard', lowerBound: 'T' }] } }],
	[inClass('java.util.@X List m;'), 'identifier.qualified', { name: { $path: 'type.element.attributed', attributes: [attribute], type: 'List' } }],

	[asValue("'a'"), 'literal.character', { content: 'a' }],
	[asValue("'\\n'"), 'literal.character', { content: escape('\\n') }],
	[asValue("'\\101'"), 'literal.character', { content: escape('\\101') }],
	[asValue("'\\u0041'"), 'literal.character', { content: escape('\\u0041') }],
	['interface I { private int X = 1; }\n', 'declaration.constant.private', { type: 'int', declarators: [{ name: 'X', value: integer(1) }] }]
];

describe.each(Object.entries(engines))('java reads take the compiler names, and the whole file builds back, in %s storage', (_, engine) => {
	const runtime = portableOn(engine);

	it.each(rows)('%j reads %s', async (source, path, read, gone = []) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, rebuilt } = await runtime;
		const structure = readOf(parsed as never);
		expect(nodesIn(structure)).toEqual([]);
		const [found] = readsAt(structure, path);
		expect(found, path).toMatchObject(read);
		for (const member of gone) expect(found).not.toHaveProperty(member);
		expect(withoutSpace(rebuilt(structure))).toBe(withoutSpace(source));
	});

	it('a bare number among the labels is a number, never the kind id of the default label', async () => {
		const { build } = await runtime;
		const clause = (...labels: readonly unknown[]) => withoutSpace(String(build({ $path: 'clause.case.switch', labels, statements: [] })));
		expect(clause(integer(5), TSKindId.DefaultCaseLabel)).toBe(`case5,${TSKindId.DefaultCaseLabel}:`);
		expect(clause(TSKindId.DefaultCaseLabel)).toBe(`case${TSKindId.DefaultCaseLabel}:`);
		expect(clause({ $path: 'literal.null' }, 'default')).toBe('casenull,default:');
		expect(clause('default')).toBe('default:');
	});

	it('builds a file without the package clause it was read with, and refuses attributes that have none', async () => {
		const { read, build } = await runtime;
		const { package: _package, ...rest } = read(engine.parse('package p;\nclass A {}\n') as never) as Read;
		expect(rest.attributes).toEqual([]);
		expect(withoutSpace(String(build(rest as never)))).toBe('classA{}');
		expect(() => build({ ...rest, attributes: [{ $path: 'attribute', path: 'B' }] } as never)).toThrow('attributes builds only beside package');
	});

	it('takes constants or patterns in one label, and a guard after patterns only', () => {
		const errors = (label: string): number => engine.parse(inMethod(`switch (x) { case ${label} -> g(); }`)).$errors.length;
		for (const label of ['1, 2', 'null, default', 'A a', 'A a when b', 'A a, B c when b', 'P(int a) when b']) expect([label, errors(label)]).toEqual([label, 0]);
		for (const label of ['1 when b', '1, A a', 'A a, 1', 'A a, default']) expect([label, errors(label) > 0]).toEqual([label, true]);
	});
});
