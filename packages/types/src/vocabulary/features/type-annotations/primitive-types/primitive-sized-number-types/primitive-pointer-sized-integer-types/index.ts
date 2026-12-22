export type * from './type.ts';

import type { PrimitiveSizedNumberTypes } from '../index.ts';

/** Primitive pointer-sized integer types: the integers as wide as a pointer built into the language. */
export interface PrimitivePointerSizedIntegerTypes extends PrimitiveSizedNumberTypes {
	readonly 'primitive-pointer-sized-integer-types': true;
}
