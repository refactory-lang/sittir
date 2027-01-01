import { afterAll, describe, expect, it } from 'vitest';
import { allGrammars } from '@semmetree/codegen/grammars';
import { computeUncoveredContentCensus } from '../../src/validate/uncovered-content.ts';
import { disposeNativeEngines } from '../../src/validate/common.ts';

afterAll(disposeNativeEngines);

describe('uncovered-content census', () => {
	for (const grammar of allGrammars()) {
		it(`finds nothing in ${grammar}: every byte sits in a visible node`, async () => {
			const census = await computeUncoveredContentCensus(grammar);
			expect(census.rows).toEqual([]);
		}, 120_000);
	}
});
