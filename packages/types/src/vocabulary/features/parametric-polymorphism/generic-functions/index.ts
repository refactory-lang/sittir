export type * from './declaration.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Generic functions: a function outside a type takes type parameters. */
export interface GenericFunctions extends ParametricPolymorphism {
	readonly 'generic-functions': true;
}
