import { describe, expect, it } from 'vitest';
import type { Rule } from '@semmetree/model/rule';
import type { RuleAnnotations } from '@semmetree/model/rule-annotations-brand';
import { makeAnnotations, mergeAnnotations, mergeOwnAnnotations } from '../../dsl/annotations.ts';
import { readAnnotations } from '@semmetree/model/annotations';

declare const rule: Rule<'link'>;
declare const annotations: RuleAnnotations;

const readsTheBagDirectly = (): void => {
	// @ts-expect-error a rule pass cannot read a label out of the bag
	void annotations.variant;
	// @ts-expect-error a rule pass cannot read the owner of a label
	void rule.annotations?.variantOf;
	// @ts-expect-error the render and co-optional facts are fields, not bag keys
	void rule.annotations?.coOptional;
	// @ts-expect-error the provenance keys are not readable from a rule pass
	void rule.annotations?.fieldSource;
	// @ts-expect-error a merged bag stays opaque
	void mergeAnnotations(annotations, undefined)?.variant;
	// @ts-expect-error a bag merged over another stays opaque
	void mergeOwnAnnotations(annotations, annotations)?.variantOf;
	// @ts-expect-error a rule has one bag
	void rule.metadata;
};

describe('the rule bag is opaque to the rule passes', () => {
	it('refuses every direct read at type-check time', () => {
		expect(typeof readsTheBagDirectly).toBe('function');
	});

	it('is read only through the sanctioned reader', () => {
		const bag = makeAnnotations({ variant: 'a', variantOf: 'p' });
		expect(readAnnotations({ annotations: bag })).toEqual({ variant: 'a', variantOf: 'p' });
	});

	it('keeps hoisted readable until the hoisted groups leave the bag', () => {
		expect(makeAnnotations({ hoisted: true }).hoisted).toBe(true);
	});
});
