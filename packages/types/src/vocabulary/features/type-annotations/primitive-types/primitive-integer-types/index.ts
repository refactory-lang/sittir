export type * from './type.ts';

import type { PrimitiveTypes } from '../index.ts';

/** Primitive integer types: an integer type of no stated size built into the language. */
export interface PrimitiveIntegerTypes extends PrimitiveTypes {
	readonly 'primitive-integer-types': true;
}
