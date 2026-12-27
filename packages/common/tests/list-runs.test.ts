import { describe, expect, it } from 'vitest';
import { addRun, standingRuns, type ItemRun } from '../src/list-runs.ts';

type Row = readonly [from: number, item: number, length: number];
const runsOf = (...rows: readonly Row[]): ItemRun[] => rows.map(([from, item, length]) => ({ from, item, length, untouched: true }));
const rowsOf = (runs: readonly ItemRun[]): readonly Row[] => runs.map(({ from, item, length }) => [from, item, length]);
const standing = (before: number, after: number, ...rows: readonly Row[]): readonly Row[] => rowsOf(standingRuns(runsOf(...rows), before, after));

describe('the items of a list that stand where one of the list before stood', () => {
	it('are those kept in order, and each new one that has the place of one that is gone', () => {
		expect(standing(4, 5, [0, 0, 2], [2, 3, 2])).toEqual([[0, 0, 2], [2, 3, 2]]);
		expect(standing(4, 4, [0, 0, 1], [2, 2, 2])).toEqual([[0, 0, 1], [1, 1, 1], [2, 2, 2]]);
		expect(standing(4, 6, [0, 0, 1], [3, 5, 1])).toEqual([[0, 0, 1], [1, 1, 2], [3, 5, 1]]);
		expect(standing(4, 1, [3, 0, 1])).toEqual([[3, 0, 1]]);
		expect(standing(3, 2)).toEqual([[0, 0, 2]]);
	});

	it('are all of them, each in its own place, when they only change places', () => {
		expect(standing(3, 3, [2, 0, 1], [1, 1, 1], [0, 2, 1])).toEqual([[0, 0, 1], [1, 1, 1], [2, 2, 1]]);
		expect(standing(5, 5, [3, 0, 2], [0, 2, 3])).toEqual([[0, 0, 5]]);
		const own = (from: number, length: number) => ({ from, item: from, length, untouched: true, others: true });
		expect(standingRuns([[0, 0, 1], [2, 1, 1], [1, 2, 1], [3, 3, 2]].map(([from, item, length]) => ({ from: from!, item: item!, length: length!, untouched: true })), 5, 5)).toEqual([own(0, 1), { ...own(1, 2), untouched: false }, own(3, 2)]);
	});

	it('are the most that stay in order when others are put in or taken out as well', () => {
		expect(standing(5, 6, [4, 0, 1], [0, 1, 4])).toEqual([[0, 1, 4], [4, 5, 1]]);
		expect(standing(6, 5, [3, 0, 3], [0, 3, 2])).toEqual([[3, 0, 3]]);
		expect(standing(5, 4, [3, 0, 1], [0, 1, 2], [4, 3, 1])).toEqual([[0, 1, 2], [4, 3, 1]]);
	});

	it('are found among many that changed places', () => {
		const count = 20_000;
		const swapped = Array.from({ length: count }, (_, item): Row => [item ^ 1, item, 1]);
		const found = standingRuns(runsOf(...swapped), count, count + 1);
		const itemsIn = (runs: readonly ItemRun[]): number => runs.reduce((items, { length }) => items + length, 0);
		expect(itemsIn(found.filter(({ untouched }) => untouched))).toBe(count / 2);
		expect(itemsIn(found)).toBe(count - 1);
	});
});

describe('a run of items', () => {
	it('goes on with the next one where both lists do, and not when one of them was changed', () => {
		const runs: ItemRun[] = [];
		for (const row of [[0, 1, 1], [1, 2, 1], [3, 3, 1], [4, 4, 0]] as const) addRun(runs, runsOf(row)[0]!);
		addRun(runs, { from: 4, item: 4, length: 1, untouched: false });
		expect(rowsOf(runs)).toEqual([[0, 1, 2], [3, 3, 1], [4, 4, 1]]);
	});
});
