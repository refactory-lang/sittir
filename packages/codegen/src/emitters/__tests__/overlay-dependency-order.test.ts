import { describe, expect, it } from 'vitest';
import { inDependencyOrder } from '../overlays/polymorphs.ts';

const chunk = (kind: string, ...uses: string[]) => ({ kind, uses: new Set(uses) });

describe('the order of the overlay consts', () => {
	it('places a const before the ones that read it, and keeps the given order otherwise', () => {
		const ordered = inDependencyOrder([chunk('a', 'c'), chunk('b'), chunk('c', 'c', 'elsewhere')]);
		expect(ordered.map(({ kind }) => kind)).toEqual(['b', 'c', 'a']);
	});

	it('refuses consts that read each other, and names them', () => {
		expect(() => inDependencyOrder([chunk('free'), chunk('pointer', 'target'), chunk('target', 'pointer')])).toThrow(/no order: each of 'pointer', 'target'/);
	});
});
