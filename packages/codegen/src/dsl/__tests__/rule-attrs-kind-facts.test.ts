import { describe, expect, it } from 'vitest';
import { makeAnnotations } from '../annotations.ts';
import { withKindFacts } from '../rule-attrs.ts';
import type { AnyRule } from '@semmetree/model/rule';

describe('withKindFacts', () => {
	it('takes an authored label whole over an automatic one, with no stamp left behind', () => {
		const result = { type: 'SYMBOL', name: 'x', annotations: makeAnnotations({ variant: 'auto', variantOf: 'p', definedBy: 'enrich' }) } as unknown as AnyRule;
		const source = { type: 'FIELD', name: 'f', annotations: makeAnnotations({ variant: 'mine', variantOf: 'p' }) } as unknown as AnyRule;
		expect(withKindFacts(result, source).annotations).toEqual({ variant: 'mine', variantOf: 'p' });
	});
});
