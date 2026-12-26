import { describe, expectTypeOf, it } from 'vitest';
// @ts-expect-error a node is marked by `NodeMarker`, which doesn't say who made it
import type { HoldsSource } from '../src/index.ts';
// @ts-expect-error the brand is `NodeBrand`
import type { SourceMember } from '../src/index.ts';

describe('names that said where a node came from', () => {
	it('are exported by no declaration', () => {
		expectTypeOf<HoldsSource>().toBeAny();
		expectTypeOf<typeof SourceMember>().toBeAny();
	});
});
