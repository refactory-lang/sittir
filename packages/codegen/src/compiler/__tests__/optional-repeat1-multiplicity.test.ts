import { OPTIONAL, REPEAT, REPEAT1, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect } from 'vitest';
import { deriveSlots, isNonEmpty, isMultiple } from '../model/node-map.ts';
import { flatten } from '../flatten.ts';
import type { Rule } from '@semmetree/model/rule';

// Helper — children-equivalent view over deriveSlots: kind-derived
// positional (unnamed) slots. This regression test predates the Phase
// 1d.iv unification and was scoped to the children walker; the same
// expectations hold over the unified slots view.
// Pre-process raw rules through flatten so deriveSlotsRaw receives
// canonical (wrapper-free) input.
function deriveChildren(rule: Rule<'link'>) {
	return deriveSlots(flatten(rule), { kindEntries: [] }).filter((s) => s.isUnnamed);
}

/**
 * Regression: `seq(LIT, optional(repeat1(symbol, sep)), LIT)` (the canonical
 * lift of `seq('(', optional(commaSep1(X)), ')')`) used to produce a slot
 * marked `nonEmptyArray` even though the empty case `()` is valid input.
 *
 * The bug lived in `collectChildFromMember` (deriveChildren) and in the
 * mirror in `deriveValuesForRule`: the `optional` case recursed with
 * multiplicity 'optional', but the inner `repeat1` case unconditionally
 * recursed with 'nonEmptyArray' — clobbering the outer-optional semantics.
 * Result: every container with the optional-commaSep1 shape (python
 * `parameters`, ts `formal_parameters`, python `dotted_name` after
 * commaSep1 lift, etc.) had its factory generated as `_assertNonEmpty`-
 * gated, refusing to construct the empty form.
 *
 * Fix: when `optional` directly wraps `repeat1`, recurse with 'array'
 * instead — mirroring `fieldContentMultiplicity`'s field-level rule.
 */
describe('node-map — optional(repeat1(...)) multiplicity', () => {
	it('treats optional(repeat1(symbol, sep)) as array, not nonEmptyArray', () => {
		// Body shape after evaluate's commaSep1 lift:
		//   seq('(', optional(repeat1(parameter, sep=',')), ')')
		const rule: Rule<'link'> = {
			type: SEQ,
			members: [
				{ type: STRING, value: '(' },
				{
					type: OPTIONAL,
					content: {
						type: REPEAT1,
						content: { type: SYMBOL, name: 'parameter' },
						separator: { value: { type: STRING, value: ',' } }
					}
				},
				{ type: STRING, value: ')' }
			]
		};
		const children = deriveChildren(rule);
		expect(children).toHaveLength(1);
		const slot = children[0]!;
		expect(slot.name).toBe('parameter');
		expect(isMultiple(slot)).toBe(true);
		expect(isNonEmpty(slot)).toBe(false); // CRITICAL: outer optional makes empty valid
	});

	it('still treats bare repeat1(symbol) as nonEmptyArray', () => {
		// Sanity: removing the outer optional → nonEmpty signal must survive.
		const rule: Rule<'link'> = {
			type: REPEAT1,
			content: { type: SYMBOL, name: 'parameter' }
		};
		const children = deriveChildren(rule);
		expect(children).toHaveLength(1);
		expect(isNonEmpty(children[0]!)).toBe(true);
	});

	it('treats optional(repeat(symbol)) as array (unchanged behaviour)', () => {
		// Pre-existing repeat (not repeat1) inside optional: already 'array',
		// not affected by the fix. Asserted to lock the contract.
		const rule: Rule<'link'> = {
			type: OPTIONAL,
			content: {
				type: REPEAT,
				content: { type: SYMBOL, name: 'parameter' }
			}
		};
		const children = deriveChildren(rule);
		expect(children).toHaveLength(1);
		expect(isMultiple(children[0]!)).toBe(true);
		expect(isNonEmpty(children[0]!)).toBe(false);
	});
});
