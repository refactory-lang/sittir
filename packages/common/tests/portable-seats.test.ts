import { describe, expect, it } from 'vitest';
import { buildsOnlyItem } from '@semmetree/model/portable-seats';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';

describe('buildsOnlyItem', () => {
	const route = (list: boolean, many: boolean, kind: number): PortableSlotRoute => ({
		name: 'alternative',
		steps: [],
		multiple: false,
		list,
		seats: [{ at: [1, 'alternative'], kinds: [kind], ...(many ? { many: true } : {}) }]
	});

	it("builds a list slot's only item through each route holding one node, whether or not another route of the slot holds the list: an else block, an else-if", () => {
		expect(buildsOnlyItem(route(true, false, 2))).toBe(true);
		expect(buildsOnlyItem(route(true, false, 3))).toBe(true);
	});

	it('builds no only item through a route holding the list, nor through a slot that takes one value', () => {
		expect(buildsOnlyItem(route(true, true, 3))).toBe(false);
		expect(buildsOnlyItem(route(false, false, 2))).toBe(false);
	});
});
