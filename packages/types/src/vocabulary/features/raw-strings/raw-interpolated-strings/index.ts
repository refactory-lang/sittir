export type * from './literal.ts';

import type { RawStrings } from '../index.ts';
import type { InterpolatedStrings } from '../../string-interpolation/interpolated-strings/index.ts';

/** Raw interpolated strings: an interpolated string whose text escapes nothing. */
export interface RawInterpolatedStrings extends RawStrings, InterpolatedStrings {
	readonly 'raw-interpolated-strings': true;
}
