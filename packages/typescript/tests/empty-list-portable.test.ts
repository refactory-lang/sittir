import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const STORAGES = ['arena', 'object'] as const;
const runtimes = await Promise.all(
	STORAGES.map(async (nodeStorage) => {
		const engine = await sharedEngine(() => createEngine(typescript, { api: 'strict', nodeStorage }));
		return { nodeStorage, engine, runtime: await portableOn(engine) };
	})
);

describe.each(runtimes)('an empty list in the portable api, in $nodeStorage storage', ({ engine, runtime }) => {
	const read = (source: string) => (runtime.read(engine.parse(source)) as { readonly statements: readonly unknown[] }).statements[0];

	it('reads type parameters that are left out as none', () => {
		expect(read('function f() {}')).toMatchObject({ typeParameters: [], parameters: [] });
		expect(read('class A {}')).toMatchObject({ typeParameters: [] });
	});

	it('leaves the arguments of `new Foo` missing, and reads those of `new Foo()` as none', () => {
		expect(read('new Foo')).not.toHaveProperty('arguments');
		expect(read('new Foo()')).toHaveProperty('arguments', []);
	});

	it('leaves the alternative of an `if` without `else` missing', () => {
		expect(read('if (a) {}')).not.toHaveProperty('alternative');
		expect(read('if (a) {} else {}')).toHaveProperty('alternative');
	});

	it.each(['function f() {}', 'class A {}', 'new Foo', 'new Foo()'])('builds %s back from what it read', (source) => {
		expect(String(engine.render(runtime.build(read(source) as never) as never)).replace(/;?\s*$/, '')).toBe(source);
	});

	it('reads the attributes of a method as none, in a class and in an object literal', () => {
		const [inClass, inObject] = [
			(read('class A { m() {} }') as { readonly members: readonly unknown[] }).members[0],
			(read('({ m() {} })') as { readonly expression: { readonly properties: readonly unknown[] } }).expression.properties[0]
		];
		for (const method of [inClass, inObject]) expect(method).toMatchObject({ $path: 'declaration.member.method', attributes: [] });
		expect(engine.render(runtime.build(read('({ m() {} })') as never) as never).toString().replace(/\s+/g, ' ')).toContain('m() {}');
		expect(read('export { a }')).not.toHaveProperty('attributes');
	});
});
