export type * from './type.ts';

import type { PrimitiveTypes } from '../index.ts';

/** Sized primitive types: the character type and the numbers of a stated size a language reserves names for. */
export interface SizedPrimitiveTypes extends PrimitiveTypes {
	readonly 'sized-primitive-types': true;
}
