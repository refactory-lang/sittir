import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@sittir/common';

describe('a strict list builder given an object with no $type', () => {
	for (const nodeStorage of ['object', 'arena'] as const) {
		it(`refuses it at build, naming the builder and the item it expects (${nodeStorage})`, async () => {
			using py = await createEngine(python, { api: 'strict', nodeStorage });
			const items = [py.build.identifier('a'), py.build.identifier('b')];
			expect(() => py.build.expressionList({ items } as never)).toThrow(/^ExpressionList\.\w+: a strict factory takes a built node, not a object; expected a built Expression/);
		});

		it(`still builds its items given positionally (${nodeStorage})`, async () => {
			using py = await createEngine(python, { api: 'strict', nodeStorage });
			expect(py.build.expressionList(py.build.identifier('a'), py.build.identifier('b')).$render()).toBe('a, b');
		});
	}
});
