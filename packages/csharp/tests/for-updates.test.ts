import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))("C#'s for statement keeps every update in %s storage", (_, engine) => {
	const { build, kinds } = engine;
	const oneLine = (node: unknown): string => String(engine.render(node as never)).replace(/\s+/g, ' ').trim();
	const loopOf = (statement: string) => {
		const parsed = engine.parse(`class C { void M() { ${statement} } }`);
		expect(parsed.$errors).toHaveLength(0);
		return [...parsed.$query().$descendants.ofType(kinds.ForStatement)][0]!;
	};

	it.each(['i++', 'i++, j--', 'i++, j--, k = 1'])('%s', (updates) => {
		const loop = loopOf(`for (i = 0, j = 9; i < j; ${updates}) ;`);
		expect([...loop.update()].map(oneLine)).toEqual(updates.split(', '));
		expect(oneLine(loop.$with.body(loop.body()))).toBe(`for (i = 0, j = 9; i < j; ${updates}) ;`);
	});

	it('takes statement expressions alone, and no comma after the last', () => {
		const errorsOf = (head: string): number => engine.parse(`class C { void M() { for (${head}) ; } }`).$errors.length;
		for (const head of ['a = 1, b(); a < b; a++', 'var a = 1; ; ', '; ; await a', 'new A(); ; --a']) expect(errorsOf(head), head).toBe(0);
		for (const head of ['a; ; ', '; ; a', '; ; a + 1', 'a = 1,; ; ', '; ; a++,', 'new int[1]; ; ', '; ; new int[1]']) expect(errorsOf(head), head).toBeGreaterThan(0);
	});

	it('takes the same as a statement', () => {
		const errorsOf = (statement: string): number => engine.parse(`class C { void M() { ${statement} } }`).$errors.length;
		for (const statement of ['a = 1;', 'b();', 'await a;', 'new A();', 'new A { X = 1 };', 'new A<B[]>();', 'var x = new int[1];', 'f(new A[2] { a, b });']) expect(errorsOf(statement), statement).toBe(0);
		for (const statement of ['-a;', 'a!;', '(f());', 'new int[1];', 'new A[1];', 'new int[] { 1 };']) expect(errorsOf(statement), statement).toBeGreaterThan(0);
	});

	it('reads no update where there is none', () => {
		const loop = loopOf('for (;;) ;');
		expect([...loop.update()]).toEqual([]);
		const [first, second] = [...loopOf('for (;; a++, b()) ;').update()];
		expect(oneLine(loop.$with.update(first!, second!))).toBe('for (;; a++, b()) ;');
		expect(() => oneLine(loop.$with.update(build.identifier('a') as never))).toThrow();
	});
});
