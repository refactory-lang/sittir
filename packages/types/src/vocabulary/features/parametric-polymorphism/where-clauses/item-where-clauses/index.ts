export type * from './declaration.ts';

import type { WhereClauses } from '../index.ts';

/** Item where clauses: an enumeration, an extension or a type alias bounds its type parameters in where clauses. */
export interface ItemWhereClauses extends WhereClauses {
	readonly 'item-where-clauses': true;
}
