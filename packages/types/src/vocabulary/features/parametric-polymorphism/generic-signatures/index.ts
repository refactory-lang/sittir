export type * from './declaration.ts';
export type * from './expression.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Generic signatures: type parameters on function, method and interface signatures, and type arguments on instantiations and calls. */
export interface GenericSignatures extends ParametricPolymorphism {
	readonly 'generic-signatures': true;
}
