export type * from './type.ts';

import type { PrimitiveSizedNumberTypes } from '../index.ts';

/** Primitive wide integer types: the 128-bit integers built into the language. */
export interface PrimitiveWideIntegerTypes extends PrimitiveSizedNumberTypes {
	readonly 'primitive-wide-integer-types': true;
}
