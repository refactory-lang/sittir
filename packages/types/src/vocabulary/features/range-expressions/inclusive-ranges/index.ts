export type * from './expression.ts';
export type * from './pattern.ts';

import type { RangeExpressions } from '../index.ts';

/** Inclusive ranges: a range that holds its last value too, and a pattern that a range's values match. */
export interface InclusiveRanges extends RangeExpressions {
	readonly 'inclusive-ranges': true;
}
