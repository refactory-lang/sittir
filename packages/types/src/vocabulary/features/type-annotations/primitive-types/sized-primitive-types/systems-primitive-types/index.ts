export type * from './type.ts';

import type { SizedPrimitiveTypes } from '../index.ts';

/** Systems primitive types: the 128-bit and pointer-sized integers a language reserves names for. */
export interface SystemsPrimitiveTypes extends SizedPrimitiveTypes {
	readonly 'systems-primitive-types': true;
}
