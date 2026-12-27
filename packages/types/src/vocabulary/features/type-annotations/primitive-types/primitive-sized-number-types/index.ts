export type * from './type.ts';

import type { PrimitiveTypes } from '../index.ts';
import type { PrimitiveIntegerTypes } from '../primitive-integer-types/index.ts';

/** Primitive sized number types: the 32-bit floating type and the 8 to 64-bit integers built into the language. */
export interface PrimitiveSizedNumberTypes extends PrimitiveTypes, PrimitiveIntegerTypes {
	readonly 'primitive-sized-number-types': true;
}
