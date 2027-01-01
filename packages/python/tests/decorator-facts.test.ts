import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import type { NodeStorageOptions } from '@semmetree/types';
import python from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const STORAGES: readonly (readonly [string, NodeStorageOptions])[] = [
	['arena storage', {}],
	['object storage', { nodeStorage: 'object' }]
];
const classOf = (...lines: readonly string[]): string => `class A:\n${lines.map((line) => `    ${line}\n`).join('')}`;
const named = (name: string, qualifier?: string): Read => ({
	$path: 'attribute',
	path: qualifier === undefined ? name : { $path: 'identifier.qualified', name, qualifier: { $path: 'identifier.qualified', name: qualifier } }
});
const cache = named('cache', 'functools');

const runtimes = new Map(await Promise.all(STORAGES.map(async ([name, storage]) => [name, await portableOn(await sharedEngine(() => createEngine(python, { api: 'strict', ...storage })))] as const)));

describe.each(STORAGES)('a decorator that states a fact is that fact, in %s', (name) => {
	const runtime = runtimes.get(name)!;
	const memberOf = (source: string): Read => {
		const file = runtime.read(runtime.engine.parse(source)) as Read;
		return ((file.statements as readonly Read[])[0]!.members as readonly Read[])[0]!;
	};
	const inClass = (member: Read): string =>
		String(runtime.engine.render(runtime.build({ $path: 'declaration.type.class', name: 'A', bases: [], members: [member] } as never) as never));

	it.each([
		[classOf('@property', 'def x(self) -> int:', '    return 1'), 'declaration.member.accessor.getter', {}, { getter: { index: 0, spelling: 'property' } }],
		[classOf('@x.setter', 'def x(self, v):', '    pass'), 'declaration.member.accessor.setter', {}, { setter: { index: 0 } }],
		[classOf('@staticmethod', 'def f():', '    pass'), 'declaration.member.method.static', {}, { static: { index: 0, spelling: 'staticmethod' } }],
		[classOf('@override', 'def f(self):', '    pass'), 'declaration.member.method', { $modifiers: ['override'] }, { override: { index: 0, spelling: 'override' } }],
		[classOf('@typing.override', 'def f(self):', '    pass'), 'declaration.member.method', { $modifiers: ['override'] }, { override: { index: 0, spelling: 'typing.override' } }]
	])('reads %j with its decorator consumed, where it sat and how it was spelled recorded, and builds it back', (source, path, flags, at) => {
		expect(memberOf(source)).toMatchObject({ $path: path, ...flags, $at: at, attributes: [] });
		expect(String(runtime.engine.render(runtime.build(runtime.read(runtime.engine.parse(source)) as never) as never))).toBe(source);
	});

	it("reads a getter's lone self as no parameters, and builds the self back", () => {
		const source = classOf('@property', 'def x(self):', '    return 1');
		const member = memberOf(source);
		expect(member).toMatchObject({ $path: 'declaration.member.accessor.getter', name: 'x' });
		expect(member.parameters).toBeUndefined();
		expect(inClass(member)).toBe(source);
		expect(inClass({ $path: 'declaration.member.accessor.getter', name: 'x', statements: ['pass'] })).toBe(classOf('@property', 'def x(self):', '    pass'));
	});

	it.each([
		[classOf('@property', 'def x(a):', '    return 1'), 'declaration.function', ['a']],
		[classOf('@property', 'def x(self, b):', '    return 1'), 'declaration.member.method', ['b']],
		[classOf('@property', 'def x(self, /):', '    return 1'), 'declaration.member.method', ['/']],
		[classOf('@property', 'def x(*, self):', '    return 1'), 'declaration.function', ['*', 'self']]
	])('reads %j, whose parameters are not a lone self, as a %s that keeps them and its decorator', (source, path, parameters) => {
		const member = memberOf(source);
		expect(member).toMatchObject({ $path: path, parameters, attributes: [named('property')] });
		expect(String(runtime.engine.render(runtime.build(runtime.read(runtime.engine.parse(source)) as never) as never))).toBe(source);
	});

	it('reads a classmethod whose cls is keyword-only as a function, and builds its parameters back', () => {
		const source = classOf('@classmethod', 'def f(*, cls):', '    pass');
		expect(memberOf(source)).toMatchObject({ $path: 'declaration.function', parameters: ['*', 'cls'], attributes: [named('classmethod')] });
		expect(String(runtime.engine.render(runtime.build(runtime.read(runtime.engine.parse(source)) as never) as never))).toBe(source);
	});

	it("reads a getter's return annotation as the property's type", () => {
		expect(memberOf(classOf('@property', 'def x(self) -> int:', '    return 1'))).toMatchObject({ type: 'int' });
	});

	it("reads a setter's return annotation as its return type, never as the property's type, and builds it back", () => {
		const source = classOf('@x.setter', 'def x(self, v: int) -> None:', '    pass');
		const member = memberOf(source);
		expect(member).toMatchObject({ $path: 'declaration.member.accessor.setter', returnType: { $path: 'literal.null' } });
		expect(member.type).toBeUndefined();
		expect(inClass(member)).toBe(source);
	});

	it("reads an accessor's docstring as a method's is read, and builds it back", () => {
		const source = classOf('@property', 'def x(self) -> int:', '    """The x."""', '    return 1');
		const member = memberOf(source);
		const method = memberOf(classOf('def x(self) -> int:', '    """The x."""', '    return 1'));
		expect(member).toMatchObject({ $path: 'declaration.member.accessor.getter', statements: method.statements });
		expect(member.doc).toEqual(method.doc);
		expect(inClass(member)).toBe(source);
	});

	it("reads a generic accessor's type parameters and builds them back", () => {
		const source = classOf('@property', 'def x[T](self) -> T:', '    return self._x');
		const member = memberOf(source);
		expect(member).toMatchObject({ $path: 'declaration.member.accessor.getter', typeParameters: [{}] });
		expect(inClass(member)).toBe(source);
	});

	it.each([
		[classOf('@property', '@functools.cache', 'def x(self):', '    return 1'), 0],
		[classOf('@functools.cache', '@property', 'def x(self):', '    return 1'), 1]
	])('keeps the order of %j: the getter records its index, the other decorator stays, and a rebuild puts the getter back where it was', (source, index) => {
		const member = memberOf(source);
		expect(member).toMatchObject({ $path: 'declaration.member.accessor.getter', $at: { getter: { index, spelling: 'property' } }, attributes: [cache] });
		expect(inClass(member)).toBe(source);
	});

	it('builds fresh facts outermost, descriptor decorators above @override as PEP 698 orders them', () => {
		const getter = { $path: 'declaration.member.accessor.getter', $modifiers: ['override'], name: 'x', statements: ['pass'] };
		expect(inClass(getter)).toBe(classOf('@property', '@override', 'def x(self):', '    pass'));
		expect(inClass({ ...getter, attributes: [cache] })).toBe(classOf('@property', '@override', '@functools.cache', 'def x(self):', '    pass'));
		expect(inClass({ $path: 'declaration.member.method.static', name: 'f', parameters: [], statements: ['pass'] })).toBe(classOf('@staticmethod', 'def f():', '    pass'));
		expect(inClass({ $path: 'declaration.member.accessor.setter', name: 'x', parameter: 'v', statements: ['pass'] })).toBe(classOf('@x.setter', 'def x(self, v):', '    pass'));
	});

	it('spells a fact as the spelling its $at names, the first spelling when it names none, and refuses a spelling the grammar has none of', () => {
		const method = { $path: 'declaration.member.method', $modifiers: ['override'], name: 'f', parameters: [], statements: ['pass'] };
		expect(inClass({ ...method, $at: { override: { index: 0, spelling: 'typing.override' } } })).toBe(classOf('@typing.override', 'def f(self):', '    pass'));
		expect(inClass({ ...method, $at: { override: { index: 0 } } })).toBe(classOf('@override', 'def f(self):', '    pass'));
		expect(() => inClass({ ...method, $at: { override: { index: 0, spelling: 'typing_extensions.override' } } })).toThrow(
			'declaration.member.method.override has no spelling "typing_extensions.override"'
		);
		expect(() => inClass({ $path: 'declaration.member.method', name: 'f', parameters: [], statements: ['pass'], $at: { override: { index: 0 } } })).toThrow(
			'declaration.member.method: $at names override, which it does not set'
		);
	});

	it('builds a getter on its own in the container that spells it', () => {
		const getter = runtime.build({ $path: 'declaration.member.accessor.getter', name: 'x', statements: ['pass'] } as never);
		expect(String(runtime.engine.render(getter as never))).toBe('@property\ndef x(self):\n    pass\n');
		expect(runtime.read(getter as never)).toMatchObject({ $path: 'declaration.member.accessor.getter', name: 'x', $at: { getter: { index: 0, spelling: 'property' } } });
	});

	it('keeps a decorator that spells a fact its path cannot state as an attribute', () => {
		const source = classOf('@override', 'def f(x):', '    pass');
		expect(memberOf(source)).toEqual({ $path: 'declaration.function', name: 'f', typeParameters: [], parameters: ['x'], statements: ['pass'], attributes: [named('override')] });
	});

	it('reads a decorator that only resembles a fact as an attribute', () => {
		expect(memberOf(classOf('@y.setter', 'def x(self, v):', '    pass'))).toMatchObject({ $path: 'declaration.member.method', attributes: [named('setter', 'y')] });
		const split = memberOf(classOf('@typing.foo', '@bar.override', 'def f(self):', '    pass'));
		expect(split).toMatchObject({ $path: 'declaration.member.method' });
		expect(split.$modifiers).toBeUndefined();
		expect(split.attributes).toHaveLength(2);
	});
});
