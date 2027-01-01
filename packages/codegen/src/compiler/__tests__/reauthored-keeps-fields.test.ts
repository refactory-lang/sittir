import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { allGrammars, grammarPackage } from '../../grammars.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { droppedFieldsOf } from '../../__tests__/helpers/reauthored-fields.ts';

describe('a reauthored rule', () => {
	for (const grammar of allGrammars()) {
		it(`${grammar}: keeps every field its upstream rule declares, in itself, the rules it mints or the upstream rules the layer reauthors`, async () => {
			expect(droppedFieldsOf(await evaluatePackage(grammarPackage(grammar)))).toEqual([]);
		}, FULL_PIPELINE_TIMEOUT);
	}
});
