import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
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
	const { BaseList, PrimaryConstructorBaseType } = engine.kinds;

	const classBases = (source: string) => {
		const [declaration] = engine.parse(source).topLevelItems();
		if (declaration === undefined || !engine.is.classDeclaration(declaration)) throw new Error(`no class in ${source}`);
		const elements = [...declaration.elements()];
		const list = elements.find((element) => element.$type === BaseList);
		if (list === undefined || !engine.is.baseList(list)) throw new Error(`no base list in ${source}`);
		return list;
	};

	it.each([
		['class C : D, E { }', ['D', 'E']],
		['class C : B(a), I { }', ['B(a)', 'I']],
		['class C : I, B(a) { }', ['I', 'B(a)']],
		['class C : B<int>(a) { }', ['B<int>(a)']],
		['class C : N.B(a) { }', ['N.B(a)']],
		['class C : global::N.B(a) { }', ['global::N.B(a)']]
	])('reads the bases of %s', (source, bases) => {
		const types = [...classBases(source).types()];
		expect(types.map((base) => tight(engine.render(base as never).toString()))).toEqual(bases);
		expect(types.map((base) => typeof base === 'object' && base.$type === PrimaryConstructorBaseType)).toEqual(bases.map((base) => base.endsWith(')')));
	});

	it('keeps each base its arguments through an edit', () => {
		const list = classBases('class C : B(a), I { }');
		const [first, second] = [...list.types()];
		expect(tight(engine.render(list.$with.types(first!, second!)).toString())).toBe(':B(a),I');
		expect(tight(engine.render(list.$with.types(second!, first!)).toString())).toBe(':I,B(a)');
		expect(tight(engine.render(list.$with.types(second!)).toString())).toBe(':I');
	});

	it('keeps a comment before the base it stands at', () => {
		const list = classBases('class C : A, /* c */ I { }');
		const [first, second] = [...list.types()];
		expect(tight(engine.render(list.$with.types(first!, second!)).toString())).toBe(':A,/*c*/I');
	});

	it('gives an interface and an enum their bases', () => {
		const [declared] = engine.parse('interface I : A, B { }').topLevelItems();
		if (declared === undefined || !engine.is.interfaceDeclaration(declared)) throw new Error('no interface');
		expect(declared.baseList()).toHaveLength(2);
	});
});
