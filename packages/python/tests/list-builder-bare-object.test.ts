import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';

describe('a strict builder of positional items given an object with no $type', () => {
	for (const nodeStorage of ['object', 'arena'] as const) {
		it(`refuses it at build in a list builder, naming the builder and the item it expects (${nodeStorage})`, async () => {
			using py = await createEngine(python, { api: 'strict', nodeStorage });
			const items = [py.build.identifier('a'), py.build.identifier('b')];
			expect(() => py.build.expressionList({ items } as never)).toThrow(/^ExpressionList\.\w+: a strict factory takes a built node, not a object at index 0; expected a built Expression/);
		});

		it(`refuses it at build in a builder of spread children (${nodeStorage})`, async () => {
			using py = await createEngine(python, { api: 'strict', nodeStorage });
			const names = [py.build.identifier('a'), py.build.identifier('b')];
			expect(() => py.build.globalStatement({ names } as never)).toThrow(/^GlobalStatement\.\w+: a strict factory takes a built node, not a object at index 0; expected buildIdentifier\(…\)/);
		});

		it(`still builds items given positionally (${nodeStorage})`, async () => {
			using py = await createEngine(python, { api: 'strict', nodeStorage });
			expect(py.build.expressionList(py.build.identifier('a'), py.build.identifier('b')).$render()).toBe('a, b');
			expect(py.build.globalStatement(py.build.identifier('a'), py.build.identifier('b')).$render()).toBe('global a, b');
		});
	}
});
