export type * from './expression.ts';

import type { StringInterpolation } from '../index.ts';

/** Format specifiers: an interpolation says how its value is written. */
export interface FormatSpecifiers extends StringInterpolation {
	readonly 'format-specifiers': true;
}
