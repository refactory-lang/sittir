export type * from './literal.ts';

import type { RawStrings } from '../index.ts';
import type { MultilineStrings } from '../../multiline-strings/index.ts';
import type { FormatStrings } from '../../string-interpolation/format-strings/index.ts';
import type { RawInterpolatedStrings } from '../raw-interpolated-strings/index.ts';

/** Raw string forms: raw strings that are also multiline, bytes or deferred. */
export interface RawStringForms extends RawStrings, MultilineStrings, FormatStrings, RawInterpolatedStrings {
	readonly 'raw-string-forms': true;
}
