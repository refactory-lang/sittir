export type * from './declaration.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Generic signatures: type parameters on function, method and interface signatures. */
export interface GenericSignatures extends ParametricPolymorphism {
	readonly 'generic-signatures': true;
}
