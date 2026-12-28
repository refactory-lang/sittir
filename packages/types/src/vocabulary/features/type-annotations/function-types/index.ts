export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Function types: the type of a function, by its parameters and its result. */
export interface FunctionTypes extends TypeAnnotations {
	readonly 'function-types': true;
}
