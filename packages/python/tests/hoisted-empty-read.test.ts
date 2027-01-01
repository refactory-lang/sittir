import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

describe.each(['arena', 'object'] as const)('an empty hoisted list and an absent wrapper read as the empty list, %s storage', (nodeStorage) => {
	const open = async () => {
		const e = await createEngine(python, { nodeStorage });
		return { e, [Symbol.dispose]: () => e[Symbol.dispose]() };
	};

	it('reads a parsed `()` and an absent type parameter list as the empty list', async () => {
		using opened = await open();
		const { e } = opened;
		const fn = e.parse('def f():\n    pass\n').statements()[0];
		if (fn === undefined || !e.is.functionDefinition(fn)) throw new Error('expected a function');
		expect(fn.parameters()).toEqual([]);
		expect(fn.typeParameters()).toEqual([]);
	});

	it('reads a built function the same', async () => {
		using opened = await open();
		const { build } = opened.e;
		const fn = build.functionDefinition({ name: 'f', parameters: [], body: build.suiteBlock(build.passStatement) });
		expect(fn.parameters()).toEqual([]);
		expect(fn.typeParameters()).toEqual([]);
	});
});
