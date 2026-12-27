export type * from './declaration.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Variance annotations: a type parameter states whether its type is only taken (contravariant), only given (covariant), or both (invariant). */
export interface VarianceAnnotations extends ParametricPolymorphism {
	readonly 'variance-annotations': true;
}
