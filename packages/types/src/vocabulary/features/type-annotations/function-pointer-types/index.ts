export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';
import type { FunctionTypes } from '../function-types/index.ts';

/** Function pointer types: the type of a pointer to a function. */
export interface FunctionPointerTypes extends TypeAnnotations, FunctionTypes {
	readonly 'function-pointer-types': true;
}
