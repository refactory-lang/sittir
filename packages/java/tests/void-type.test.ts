import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))("void stands only as a method's result and in the class literal, in %s storage", (_, engine) => {
	it.each([
		'class C { void x; }',
		'class C { void f() { void x; } }',
		'class C { void[] a; }',
		'class C { int f(Object o) { return switch (o) { case void s -> 1; default -> 0; }; } }'
	])('refuses %s', (source) => {
		expect(engine.parse(source).$errors.length).toBeGreaterThan(0);
	});

	it.each([
		'class C { void m() {} }',
		'class C { @A void m() {} }',
		'class C { <T> void m() {} }',
		'interface I { void m(); }',
		'class C { Object c = void.class; }'
	])('parses %s', (source) => {
		expect(engine.parse(source).$errors).toHaveLength(0);
	});
});
