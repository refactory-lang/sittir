import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import csharp from '../src/index.ts';

const cs = await sharedEngine(() => createEngine(csharp, { api: 'portable' }));
const strict = await sharedEngine(() => createEngine(csharp, { api: 'strict' }));
const runtime = await portableOn(strict);
const text = (structure: object): string => strict.render(runtime.build(structure as never) as never).toString();
const rebuilt = (source: string): string => cs.render(cs.build.file(cs.parse(source))).toString();
const first = (source: string) => cs.parse(source).statements![0]! as Record<string, any>;
const nameOf = (value: any): unknown => (typeof value !== 'object' ? value : value.$path === 'type.expression.instantiation' ? { type: nameOf(value.type), typeArguments: value.typeArguments.map(nameOf) } : value.qualifier === undefined ? (value.name ?? value.$value ?? value) : `${nameOf(value.qualifier)}.${nameOf(value.name)}`);
const baseOf = (source: string) => {
	const { extends: base, implements: interfaces, arguments: given } = first(source);
	return { ...(base === undefined ? {} : { extends: nameOf(base) }), ...(given === undefined ? {} : { arguments: given.map(nameOf) }), ...(interfaces === undefined || interfaces.length === 0 ? {} : { implements: interfaces.map(nameOf) }) };
};

describe('a class extends one class and implements interfaces', () => {
	it.each([
		['class A : B, I { }', { extends: 'B', implements: ['I'] }],
		['class A : IFoo { }', { implements: ['IFoo'] }],
		['class A : @IFoo { }', { extends: '@IFoo' }],
		['class A : System.IDisposable { }', { implements: ['System.IDisposable'] }],
		['class A : IList<int> { }', { implements: [{ type: 'IList', typeArguments: ['int'] }] }],
		['class A : IOException { }', { extends: 'IOException' }],
		['class A : System.IO.Stream { }', { extends: 'System.IO.Stream' }],
		['class A : IO.Base { }', { extends: 'IO.Base' }],
		['class A : Item { }', { extends: 'Item' }],
		['class A : global::N.IFoo { }', { implements: ['global.N.IFoo'] }],
		['class A : object, IFoo { }', { extends: 'object', implements: ['IFoo'] }],
		['class A(int x) : B(x), IFoo { }', { extends: 'B', arguments: ['x'], implements: ['IFoo'] }],
		['class A(int x) : IFoo(x) { }', { extends: 'IFoo', arguments: ['x'] }],
		['class A : B() { }', { extends: 'B', arguments: [] }],
		['class A { }', {}],
		['record A(int X) : B(X), IFoo { }', { extends: 'B', arguments: ['X'], implements: ['IFoo'] }]
	])('%s', (source, base) => {
		expect(baseOf(source)).toEqual(base);
		expect(baseOf(rebuilt(source))).toEqual(base);
	});

	it.each([
		['class A:List<int>.Inner{}', 'class A : List<int>.Inner'],
		['class A:B<int>,IFoo,IBar{}', 'class A : B<int>, IFoo, IBar'],
		['class A(int x):B(x,1),IFoo{}', 'class A(int x) : B(x, 1), IFoo'],
		['struct S:IFoo,IBar<int>{}', 'struct S : IFoo, IBar<int>'],
		['interface I:IFoo,Bar{}', 'interface I : IFoo, Bar'],
		['enum E:byte{A}', 'enum E : byte'],
		['record struct R(int X):IFoo;', 'record struct R(int X) : IFoo']
	])('%s is built as %s', (source, built) => {
		expect(rebuilt(source).split(/\s*[{;]/)[0]).toBe(built);
	});
});

describe('a constructor hands its arguments to another', () => {
	const constructorOf = (source: string) => {
		const { initializer, arguments: given } = first(source).members[0];
		return { initializer, arguments: given?.map(nameOf) };
	};
	it.each([
		['class C { C(int x) : base(x, y) { } }', { initializer: 'base', arguments: ['x', 'y'] }],
		['class C { C() : this() { } }', { initializer: 'this', arguments: [] }],
		['class C { C() { } }', { initializer: undefined, arguments: undefined }]
	])('%s', (source, expected) => {
		expect(constructorOf(source)).toEqual(expected);
		expect(constructorOf(rebuilt(source))).toEqual(expected);
	});

	it('refuses arguments without one to hand them to', () => {
		expect(() => text({ $path: 'declaration.member.constructor', name: 'C', parameters: [], statements: [], arguments: ['x'] })).toThrow(/arguments/);
	});
});

describe('a build follows the same rule', () => {
	const built = (rest: object): string => text({ $path: 'declaration.type.class', name: 'A', members: [], ...rest });
	it('takes an interface’s name as the class only where it has arguments', () => {
		expect(() => built({ extends: 'IFoo' })).toThrow(/extends/);
		expect(built({ extends: 'IFoo', arguments: ['x'] })).toContain('A : IFoo(x)');
		expect(built({ extends: 'IOException' })).toContain('A : IOException');
	});

	it('takes any name as an interface', () => {
		expect(built({ implements: ['Foo'] })).toContain('A : Foo');
		expect(built({ extends: 'B', implements: ['Foo', 'IBar'] })).toContain('A : B, Foo, IBar');
	});

	it('refuses arguments without a class', () => {
		expect(() => built({ arguments: ['x'] })).toThrow(/arguments/);
	});
});
