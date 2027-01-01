// A comparison operator spelled by two tokens is stored as its own kind id, never as the id of the operator its text
// starts with.
import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { dataOf } from '@semmetree/common/utils';

const py = await createEngine(python, { nodeStorage: 'object' });

function operatorsOf(source: string): unknown {
	const found: unknown[] = [];
	const walk = (node: unknown): void => {
		if (node === null || typeof node !== 'object') return;
		if (Array.isArray(node)) return node.forEach(walk);
		const stored = node as Record<string, unknown>;
		if ('_operators' in stored) found.push(stored._operators);
		for (const key of Object.keys(stored)) if (key.startsWith('_')) walk(stored[key]);
	};
	walk(dataOf(py.parse(source, { depth: Infinity })));
	return found;
}

describe('comparison operators are stored by their own kind id', () => {
	it('`is not` and `is` are told apart', () => {
		expect(operatorsOf('a is not b\n')).toEqual([py.kinds.IsNot]);
		expect(operatorsOf('a is b\n')).toEqual([py.kinds.IsKeyword]);
	});
});
