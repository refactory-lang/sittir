import { describe, expect, it } from 'vitest';
import { SortedMap } from '../join-seams/sorted.ts';

describe('the sorted lookups a solved closure keeps', () => {
	it('answers a map as the map it was built from', () => {
		const source = new Map([
			[9, 3],
			[2, 0],
			[41, 7]
		]);
		const sorted = new SortedMap(source);
		for (const key of [0, 2, 9, 40, 41, 42]) expect(sorted.get(key), String(key)).toBe(source.get(key));
	});
});
