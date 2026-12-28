export type * from './declaration.ts';
export type * from './expression.ts';
export type * from './type.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Generic expressions: type parameters on expressions and signatures. */
export interface GenericExpressions extends ParametricPolymorphism {
	readonly 'generic-expressions': true;
}
