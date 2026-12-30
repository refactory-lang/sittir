export type * from './expression.ts';
export type * from './literal.ts';

import type { StringInterpolation } from '../index.ts';
import type { MultilineStrings } from '../../multiline-strings/index.ts';
import type { FormatSpecifiers } from '../format-specifiers/index.ts';

/** Format strings: conversions in interpolations, deferred and multiline interpolated strings. */
export interface FormatStrings extends StringInterpolation, MultilineStrings, FormatSpecifiers {
	readonly 'format-strings': true;
}
