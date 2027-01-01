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
		expect(loop.increments().map(oneLine)).toEqual(updates.split(', '));
		expect(oneLine(loop.$with.body(loop.body()))).toBe(`for (i = 0, j = 9; i < j; ${updates}) ;`);
	});

	it('reads no update where there is none', () => {
		const loop = loopOf('for (;;) ;');
		expect(loop.increments()).toEqual([]);
		expect(oneLine(loop.$with.increments(build.identifier('a'), build.identifier('b')))).toBe('for (;; a, b) ;');
	});
});
