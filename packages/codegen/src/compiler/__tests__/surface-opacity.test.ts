import { describe, expect, it } from 'vitest';
import type { AssembledNode } from '../model/node-map.ts';
import type { NodeMap } from '../types.ts';

function readsNothingOfTheSurface(node: AssembledNode, nodeMap: NodeMap): void {
	// @ts-expect-error
	void node.builderPath;
	// @ts-expect-error
	void node.metadata.builderPath;
	// @ts-expect-error
	void nodeMap.irSurface;
}

describe('what the compiler holds of the surface', () => {
	it('has no builder path or ir surface to read', () => {
		expect(readsNothingOfTheSurface).toBeTypeOf('function');
	});
});
