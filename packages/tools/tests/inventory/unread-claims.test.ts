import { derive } from '@semmetree/codegen/bindings';
import { describe, expect, it } from 'vitest';
import { loadInputs } from '../../src/inventory/index.ts';

describe('claims no read reaches', () => {
	it('are none in any language with a portable surface', async () => {
		expect(derive(await loadInputs(['python', 'rust', 'typescript', 'go', 'java'])).unreadClaims).toEqual([]);
	}, 120_000);
});

describe('kinds a captured slot holds and no capture takes', () => {
	it('are none in any language with a portable surface', async () => {
		expect(derive(await loadInputs(['python', 'rust', 'typescript', 'go', 'java'])).uncapturedKinds).toEqual([]);
	}, 120_000);
});
