import { describe, expect, it } from 'vitest';
import { armOf, registerOwnerRenames } from '../node-map.ts';
import { makeAnnotations } from '../../../dsl/annotations.ts';

describe('registerOwnerRenames', () => {
	it('is the current grammar\'s renames alone when one rule map is registered twice', () => {
		const rules = {} as never;
		const ctx = { kindEntries: [], simplifiedRules: rules } as never;
		const arm = { annotations: makeAnnotations({ variant: 'a', variantOf: 'before' }) };
		registerOwnerRenames(rules, { renamedTo: new Map([['before', 'after']]) });
		expect(armOf(arm, ctx).variantOf).toBe('after');
		registerOwnerRenames(rules, { renamedTo: new Map() });
		expect(armOf(arm, ctx).variantOf).toBe('before');
	});
});
