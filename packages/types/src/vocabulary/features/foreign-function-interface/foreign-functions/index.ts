export type * from './declaration.ts';

import type { ForeignFunctionInterface } from '../index.ts';

/** Foreign functions: a function states the interface it is called by. */
export interface ForeignFunctions extends ForeignFunctionInterface {
	readonly 'foreign-functions': true;
}
