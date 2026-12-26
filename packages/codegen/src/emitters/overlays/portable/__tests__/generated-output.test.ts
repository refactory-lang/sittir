import { describe, expect, it } from 'vitest';
import { SHARED_HOOK_MS } from './shared-generated.ts';
import { portableMapOf } from './shared-map.ts';

describe.each(['python', 'rust', 'typescript'])('corpus validation — generator produces usable output, %s', (grammar) => {
	it(
		'generate emits all files + sane NodeMap',
		async () => {
			const { generated } = await portableMapOf(grammar);
			expect(generated.factoriesHoldFactoryMap).toBe(true);
			expect(generated.fromHoldsCoercers).toBe(true);
			expect(generated.nodeCount).toBeGreaterThan(0);
		},
		SHARED_HOOK_MS
	);
});
