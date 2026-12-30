export type * from './declaration.ts';

import type { WhereClauses } from '../index.ts';

/** Class where clauses: a class bounds its type parameters in where clauses. */
export interface ClassWhereClauses extends WhereClauses {
	readonly 'class-where-clauses': true;
}
