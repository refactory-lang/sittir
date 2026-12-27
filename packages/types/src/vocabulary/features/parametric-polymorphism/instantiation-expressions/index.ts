export type * from './expression.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Instantiation expressions: a generic value is given its type arguments without a call. */
export interface InstantiationExpressions extends ParametricPolymorphism {
	readonly 'instantiation-expressions': true;
}
