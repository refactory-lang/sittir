/**
 * Type-level pins: a bounded range is built by what it includes, exclusive when nothing says otherwise. No form is
 * named after a token one of these sets, and a pattern with only an end takes the end.
 *
 * Compile-time only: `pnpm --filter @sittir/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';
import type { Expect, FormTakesRow } from '../../types/tests/support/row-is-the-call.ts';
import type { ir as looseIr } from '../src/ir.ts';
import type { ir as strictIr } from '../src/ir-strict.ts';
import type * as T from '../src/types.ts';

const loose = await createEngine(rust);
const strict = await createEngine(rust, { api: 'strict' });

const five = strict.build.integerLiteral.decimal({ content: '5' });

export function takesTheEnds(): unknown[] {
	const { rangeExpression, rangePattern } = loose.build;
	return [
		rangeExpression.bounded({ start: 'a', end: 'b' }),
		rangeExpression.bounded({ start: 'a', operator: '..=', end: 'b' }),
		rangeExpression.bounded.exclusive({ start: 'a', end: 'b' }),
		rangeExpression.bounded.inclusive({ start: 'a', end: five }),
		rangeExpression.bounded.legacy({ start: 'a', end: 'b' }),
		rangePattern.bounded.inclusive({ start: '1', end: '2' }),
		rangePattern.upperBounded('5'),
		rangePattern.upperBounded(five),
		rangePattern.upperBounded({ end: '5' }),
		rangePattern.upperBounded({ operator: '..=', end: '5' }),
		rangePattern.upperBounded.inclusive('5'),
		strict.build.rangePattern.upperBounded(five),
		strict.build.rangePattern.upperBounded.exclusive(five),
		strict.build.rangePattern.upperBounded({ operator: rust.kinds.DotDotEq, end: five }),
		strict.build.rangeExpression.bounded({ start: five, end: five })
	];
}

export function refusals(): unknown[] {
	return [
		// @ts-expect-error no form is named after a token a form sets
		loose.build.rangeExpression.bounded.dotDot,
		// @ts-expect-error no form is named after a token a form sets
		loose.build.rangePattern.bounded.dotDotEq,
		// @ts-expect-error no form is named after a token a form sets
		loose.build.rangePattern.upperBounded.dotDotEq,
		// @ts-expect-error the form sets the operator
		loose.build.rangeExpression.bounded.inclusive({ start: 'a', operator: '..', end: 'b' }),
		// @ts-expect-error the form sets the operator
		loose.build.rangePattern.upperBounded.inclusive({ operator: '..', end: '5' }),
		// @ts-expect-error the end is required
		loose.build.rangePattern.upperBounded(),
		// @ts-expect-error the form leaves one slot, so it takes the end
		strict.build.rangePattern.upperBounded.inclusive({ end: five }),
		// @ts-expect-error the operator is chosen by the form
		loose.build.rangeExpression.bounded({ start: 'a', end: 'b' }).$with.operator
	];
}

export type EveryStrictFormTakesItsRow = [
	Expect<FormTakesRow<typeof strictIr.rangeExpression.bounded.exclusive, T.RangeExpressionBounded.Exclusive.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.rangeExpression.bounded.inclusive, T.RangeExpressionBounded.Inclusive.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.rangeExpression.bounded.legacy, T.RangeExpressionBounded.Legacy.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.rangePattern.bounded.exclusive, T.RangePatternBounded.Exclusive.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.rangePattern.bounded.inclusive, T.RangePatternBounded.Inclusive.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.rangePattern.bounded.legacy, T.RangePatternBounded.Legacy.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.rangePattern.upperBounded.exclusive, T.RangePatternUpperBounded.Exclusive.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.rangePattern.upperBounded.inclusive, T.RangePatternUpperBounded.Inclusive.BuildArgs>>
];

export type EveryLooseFormTakesItsRow = [
	Expect<FormTakesRow<typeof looseIr.rangeExpression.bounded.exclusive, T.RangeExpressionBounded.Exclusive.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.rangeExpression.bounded.inclusive, T.RangeExpressionBounded.Inclusive.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.rangeExpression.bounded.legacy, T.RangeExpressionBounded.Legacy.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.rangePattern.bounded.exclusive, T.RangePatternBounded.Exclusive.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.rangePattern.bounded.inclusive, T.RangePatternBounded.Inclusive.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.rangePattern.bounded.legacy, T.RangePatternBounded.Legacy.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.rangePattern.upperBounded.exclusive, T.RangePatternUpperBounded.Exclusive.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.rangePattern.upperBounded.inclusive, T.RangePatternUpperBounded.Inclusive.LooseArgs>>
];
