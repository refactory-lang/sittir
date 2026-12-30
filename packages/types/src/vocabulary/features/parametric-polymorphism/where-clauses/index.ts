export type * from './declaration.ts';
export type * from './element.ts';

import type { ParametricPolymorphism } from '../index.ts';

/** Where clauses: bounds on type parameters stated after the signature, apart from the parameters. */
export interface WhereClauses extends ParametricPolymorphism {
	readonly 'where-clauses': true;
}
