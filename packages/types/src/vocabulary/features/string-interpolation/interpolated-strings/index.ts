export type * from './literal.ts';

import type { StringInterpolation } from '../index.ts';

/** Interpolated strings: a string literal that holds expressions. */
export interface InterpolatedStrings extends StringInterpolation {
	readonly 'interpolated-strings': true;
}
