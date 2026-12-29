export type * from './literal.ts';

import type { InterpolatedStrings } from '../string-interpolation/interpolated-strings/index.ts';

/** Verbatim strings: a string whose text escapes nothing but its own quote. */
export interface VerbatimStrings extends InterpolatedStrings {
	readonly 'verbatim-strings': true;
}
