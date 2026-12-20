import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

const squeezed = (text: string) => text.replace(/\s+/g, '');

describe.each(Object.entries(engines))('a creation writes its constructor type arguments before the annotations on its type, in %s storage', (_, engine) => {
	it.each([
		'class A { A(){ new <B> @C D(); } }',
		'class A { A() { new <B> @C @E D(); } }',
		'class A { A() { new <B> @E @C D() {}; } }',
		'class A { void m(A a) { a.new <B> @C Inner(); } }',
		'class A { A() { new <B> D(); new @C D(); } }'
	])('writes %s through its templates in its own order', (source) => {
		const root = engine.parse(source);
		expect(root.$errors).toHaveLength(0);
		expect(squeezed(engine.diagnostics.renderTemplates(root))).toBe(squeezed(source));
	});

	it.each(['class A { A() { new @C <B> D(); } }', 'class A { A() { new @C <B> @E D(); } }'])('refuses %s', (source) => {
		expect(engine.parse(source).$errors.length).toBeGreaterThan(0);
	});

	it.each(['new <B> @C @E D()', 'new <B> @E @C D()'])('builds %s from its parts as a read of it writes it', (creation) => {
		const read = engine.parse(`class A { A() { ${creation}; } }`);
		const [created] = [...engine.query(read).$descendants.ofType(engine.kinds.UnqualifiedObjectCreationExpression)];
		const built = engine.build.unqualifiedObjectCreationExpression({
			typeArguments: created!.typeArguments(),
			annotations: created!.annotations(),
			type: created!.type(),
			arguments: created!.arguments()
		});
		expect(squeezed(built.$render())).toBe(squeezed(creation));
		expect(squeezed(engine.diagnostics.renderTemplates(created!))).toBe(squeezed(creation));
	});
});
