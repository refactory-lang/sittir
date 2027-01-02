import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { describe, expect, it } from 'vitest';
import language from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;

const engines = {
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' }))
};

const tight = (text: string): string => text.replace(/\s+/g, '');

describe.each(STORAGES)('a base list, in %s storage', (storage) => {
	const engine = engines[storage];
	const { BaseListClass, BaseListInterfaces, EnumBase, InterfaceBase, PrimaryConstructorBaseType } = engine.kinds;
	const written = (node: unknown): string => tight(engine.render(node as never).toString());

	const only = <K extends typeof BaseListClass | typeof BaseListInterfaces | typeof EnumBase | typeof InterfaceBase>(kind: K, source: string) => {
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		const list = parsed.$query().$descendants.ofType(kind).at(0);
		if (list === undefined) throw new Error(`no ${kind} in ${source}`);
		return list;
	};

	it.each([
		['class C : D, E { }', 'D', ['E']],
		['class C : B(a), I { }', 'B(a)', ['I']],
		['class C : B<int>(a) { }', 'B<int>(a)', []],
		['class C : N.B(a) { }', 'N.B(a)', []],
		['class C : global::N.B(a) { }', 'global::N.B(a)', []],
		['class C : IFoo(a), IBar { }', 'IFoo(a)', ['IBar']]
	])('reads the class and the interfaces of %s', (source, base, interfaces) => {
		const list = only(BaseListClass, source);
		const extended = list.extends();
		expect(written(extended)).toBe(base);
		expect(typeof extended === 'object' && extended.$type === PrimaryConstructorBaseType).toBe(base.endsWith(')'));
		expect([...list.implements()].map(written)).toEqual(interfaces);
	});

	it('reads the interfaces alone where the first name is an interface’s', () => {
		expect([...only(BaseListInterfaces, 'class C : IFoo, B { }').implements()].map(written)).toEqual(['IFoo', 'B']);
	});

	it.each(['class C : I, B(a) { }', 'class C : int[] { }', 'class C : int { }', 'enum E : int[] { }', 'enum E : int? { }'])('refuses %s, as C# does', (source) => {
		expect(engine.parse(source).$errors.length).toBeGreaterThan(0);
	});

	it('keeps the class its arguments through an edit of the interfaces', () => {
		const list = only(BaseListClass, 'class C : B(a), I, J { }');
		const [first, second] = [...list.implements()];
		expect(written(list.$with.implements(second!, first!))).toBe(':B(a),J,I');
		expect(written(list.$with.implements(second!))).toBe(':B(a),J');
		expect(written(list.$with.extends(engine.build.identifier('D')))).toBe(':D,I,J');
	});

	it('keeps a comment before the base it stands at', () => {
		const list = only(BaseListClass, 'class C : A, /* c */ I, J { }');
		const [first, second] = [...list.implements()];
		expect(written(list.$with.implements(first!, second!))).toBe(':A,/*c*/I,J');
	});

	it('gives a struct, an interface and an enum their bases', () => {
		expect([...only(InterfaceBase, 'struct S : IA, B { }').types()].map(written)).toEqual(['IA', 'B']);
		expect([...only(InterfaceBase, 'interface I : A, B<int> { }').types()].map(written)).toEqual(['A', 'B<int>']);
		expect(written(only(EnumBase, 'enum E : byte { A }').type())).toBe('byte');
	});
});
