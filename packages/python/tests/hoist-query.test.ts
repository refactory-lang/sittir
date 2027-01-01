import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a query over a slot whose getter reads through a wrapper, %s storage', (nodeStorage) => {
	it('goes over the items the getter returns, and not the wrapper', async () => {
		using e = await createEngine(python, { nodeStorage });
		const item = e.parse('def f(a, b):\n    pass\n').statements()[0]!;
		const slot = [...(e.query(item) as unknown as { readonly parameters: Iterable<{ readonly $type: number; $text(): string }> }).parameters];
		expect(slot.map((node) => node.$type)).toEqual([e.kinds.Identifier, e.kinds.Identifier]);
		expect(slot.map((node) => node.$text())).toEqual(['a', 'b']);
	});
});
