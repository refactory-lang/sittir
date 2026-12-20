import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

const tokens = (text: string) => text.match(/[A-Za-z_$][\w$]*|\S/g) ?? [];

describe.each(Object.entries(engines))('a creation writes its constructor type arguments before the annotations on its type, in %s storage', (_, engine) => {
	const { build } = engine;

	it.each([
		'class A { A(){ new <B> @C D(); } }',
		'class A { A() { new <B> @C @E D(); } }',
		'class A { A() { new <B> @E @C D() {}; } }',
		'class A { void m(A a) { a.new <B> @C Inner(); } }',
		'class A { A() { new <B> D(); new @C D(); } }'
	])('writes %s through its templates in its own order', (source) => {
		const root = engine.parse(source);
		expect(root.$errors).toHaveLength(0);
		expect(tokens(engine.diagnostics.renderTemplates(root))).toEqual(tokens(source));
	});

	it.each(['class A { A() { new @C <B> D(); } }', 'class A { A() { new @C <B> @E D(); } }'])('refuses %s', (source) => {
		expect(engine.parse(source).$errors.length).toBeGreaterThan(0);
	});

	it.each([
		['C', 'E'],
		['E', 'C']
	])('builds new <B> @%s @%s D() from text as a read of it writes it', (first, second) => {
		const creation = `new <B> @${first} @${second} D()`;
		const built = build.unqualifiedObjectCreationExpression({
			typeArguments: build.typeArguments(['B']),
			annotations: [build.markerAnnotation(first), build.markerAnnotation(second)],
			type: 'D',
			arguments: build.argumentList()
		});
		const read = engine.parse(`class A { A() { ${creation}; } }`);
		const [created] = [...engine.query(read).$descendants.ofType(engine.kinds.UnqualifiedObjectCreationExpression)];
		expect(tokens(built.$render())).toEqual(tokens(creation));
		expect(tokens(engine.diagnostics.renderTemplates(created!))).toEqual(tokens(built.$render()));
	});
});
