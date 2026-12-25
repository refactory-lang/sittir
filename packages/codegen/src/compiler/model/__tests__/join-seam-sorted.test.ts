import { describe, expect, it } from 'vitest';
import { SortedMap, SortedRows } from '../join-seams/sorted.ts';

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

	it('keeps the keys of one row apart from the next row', () => {
		const source = new Map([
			[
				5,
				new Map([
					[8, 1],
					[3, 2]
				])
			],
			[1, new Map([[4, 3]])],
			[7, new Map<number, number>()]
		]);
		const sorted = new SortedRows(source);
		for (const row of [1, 5, 6, 7]) for (const key of [3, 4, 8]) expect(sorted.get(row, key), `${row}/${key}`).toBe(source.get(row)?.get(key));
	});
});
