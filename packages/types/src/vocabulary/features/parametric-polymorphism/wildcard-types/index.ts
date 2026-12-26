export type * from './type.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Wildcard types: a type argument that stands for any type, or for any type within a bound, as `?` and `? extends T`. */
export interface WildcardTypes extends ParametricPolymorphism {
	readonly 'wildcard-types': true;
}
