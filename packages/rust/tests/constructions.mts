// The engines the side tests render through, one per construction.
import { expect } from 'vitest';
import { createEngine } from '@semmetree/common';
import type { NodeMethods } from '@semmetree/types';
import { coordinateOf, isLeafLiteral } from '@semmetree/common/utils';
import { carryTree } from '../../common/src/tree-token.ts';
import rust from '../src/index.ts';

export const objects = await createEngine(rust, { nodeStorage: 'object' });
export type Engine = typeof objects;
export const records = await createEngine(rust);
export const constructions: readonly [string, Engine][] = [
	['objects', objects],
	['records', records]
];

type Read = { readonly $type: number; $text?(): string };

// What a holder reads back for a child its builder was given: for a leaf, a
// view of the given kind and text; otherwise another view of the given node.
export function expectGiven(read: unknown, given: object): void {
	if (isLeafLiteral(given)) {
		expect(read).not.toBe(given);
		expect((read as Read).$type).toBe(given.$type);
		expect((read as Read).$text?.()).toBe(given.$text());
		return;
	}
	expect(asNode(read).$equals(given)).toBe(true);
	expect((read as Read).$type).toBe((given as Read).$type);
	expect((read as Read).$text?.()).toBe((given as Read).$text?.());
}

// A parsed node's coordinate as a lazy caller holds it: a copy that still holds its tree.
export function asNode(value: unknown): NodeMethods {
	if (typeof value !== 'object' || value === null) throw new Error('expected a node');
	return value as NodeMethods;
}

export const heldCoordinate = (node: object): object => carryTree(node, { ...coordinateOf(node)! });
