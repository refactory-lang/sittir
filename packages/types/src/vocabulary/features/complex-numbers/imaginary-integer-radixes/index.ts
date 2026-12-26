export type * from './literal.ts';

import type { ComplexNumbers } from '../index.ts';

/** Imaginary integer radixes: imaginary integer literals written in binary, octal or hex, as Go's `0x1Fi`. */
export interface ImaginaryIntegerRadixes extends ComplexNumbers {
	readonly 'imaginary-integer-radixes': true;
}
