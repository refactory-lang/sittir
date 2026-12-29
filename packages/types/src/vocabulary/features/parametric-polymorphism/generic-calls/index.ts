export type * from './expression.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Generic calls: a call states the type arguments of what it calls. */
export interface GenericCalls extends ParametricPolymorphism {
	readonly 'generic-calls': true;
}
