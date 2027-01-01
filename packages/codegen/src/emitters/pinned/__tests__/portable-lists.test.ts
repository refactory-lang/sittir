import { expect, it } from 'vitest';
import { containerLists, readsList, type PortableBuildTable, type PortableSlotRoute } from '@semmetree/model/portable-table';

const route = (facts: Partial<PortableSlotRoute>): PortableSlotRoute => ({ name: 'held', steps: [], seats: [], multiple: false, ...facts }) as unknown as PortableSlotRoute;

const CASES = [
	['a list by its own shape', { multiple: true }, true],
	['a list its path declares', { list: true }, true],
	['one value its path declares, though the grammar repeats it', { list: false, multiple: true }, false],
	['a list whose missing container is kept apart', { list: true, emptyContainer: true }, false],
	['one value', {}, false]
] as const;

it.each(CASES)('%s: the reader and what a container holds agree on it', (_, facts, listed) => {
	const held = route(facts as Partial<PortableSlotRoute>);
	const seat = { at: [1, 'items'], kinds: [2], within: [{ key: 'element', slots: [held] }] };
	const table = { paths: { outer: { arms: [{ kind: 1, slots: [route({ name: 'items', seats: [seat] } as never)] }] } } } as unknown as PortableBuildTable;
	expect(readsList(held)).toBe(listed);
	expect(containerLists(table).get(2)?.has('held') ?? false).toBe(listed);
});
