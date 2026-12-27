export type * from './declaration.ts';
export type * from './type.ts';

import type { ForeignFunctionInterface } from '../index.ts';

/** Foreign functions: a function, a function type or a group of declarations states the interface it is called by. */
export interface ForeignFunctions extends ForeignFunctionInterface {
	readonly 'foreign-functions': true;
}
