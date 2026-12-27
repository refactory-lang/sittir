export type * from './type.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Generic function types: the type of a function takes type parameters. */
export interface GenericFunctionTypes extends ParametricPolymorphism {
	readonly 'generic-function-types': true;
}
