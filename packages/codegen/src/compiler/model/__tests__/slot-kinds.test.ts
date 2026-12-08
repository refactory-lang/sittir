import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../../__tests__/helpers/emit-ready-model.ts';
import { buildSupertypeNodeSet } from '../slot-kinds.ts';

describe('buildSupertypeNodeSet', () => {
	it('keys a supertype set by kind', async () => {
		const { nodeMap } = await emitReadyModel('python');
		const sets = buildSupertypeNodeSet(nodeMap);
		expect(sets.get('expression')?.has('binary_operator')).toBe(true);
		expect(sets.has('Expression')).toBe(false);
	});
});
