import { describe, expect, it } from 'vitest';
import { makeAnnotations, mergeAnnotations } from '../annotations.ts';

describe('mergeAnnotations', () => {
	it('takes a label whole from the side that supplies it, provenance included', () => {
		const enriched = makeAnnotations({ variant: 'auto', variantOf: 'parent', definedBy: 'enrich' });
		const authored = makeAnnotations({ variant: 'mine', variantOf: 'parent' });
		expect(mergeAnnotations(enriched, authored)).toEqual({ variant: 'mine', variantOf: 'parent' });
	});

	it('keeps the label when the other side supplies only other facts', () => {
		const enriched = makeAnnotations({ variant: 'auto', variantOf: 'parent', definedBy: 'enrich' });
		expect(mergeAnnotations(enriched, makeAnnotations({ default: true }))).toEqual({ variant: 'auto', variantOf: 'parent', definedBy: 'enrich', default: true });
	});
});
