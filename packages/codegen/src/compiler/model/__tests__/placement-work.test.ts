import { beforeAll, describe, expect, it, vi } from 'vitest';

const expanded = vi.hoisted(() => ({ calls: 0 }));

vi.mock('../slot-kinds.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../slot-kinds.ts')>();
	return {
		...actual,
		expandAndDedupeContentTypes: (...args: Parameters<typeof actual.expandAndDedupeContentTypes>) => {
			expanded.calls++;
			return actual.expandAndDedupeContentTypes(...args);
		}
	};
});

import { emitReadyModel } from '../../../__tests__/helpers/emit-ready-model.ts';
import type { NodeMap } from '../../types.ts';
import { nodePlacementsAt } from '../from.ts';
import { AbstractAssembledCompound, storageNodeOf } from '../node-map.ts';

describe('where a node goes, asked of every slot of python', () => {
	let nodeMap: NodeMap;

	beforeAll(async () => {
		({ nodeMap } = await emitReadyModel('python'));
	});

	it('expands the kinds of a slot a few times, however many kinds are asked about', () => {
		const slots = [...nodeMap.nodes.values()].flatMap((node) => {
			const storage = storageNodeOf(node);
			return storage instanceof AbstractAssembledCompound ? storage.slots : [];
		});
		expanded.calls = 0;
		for (const slot of slots) nodePlacementsAt(slot, nodeMap);
		expect(expanded.calls).toBeLessThan(3 * (slots.length + nodeMap.nodes.size));
	});
});
