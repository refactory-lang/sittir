export type * from './clause.ts';
export type * from './element.ts';
export type * from './expression.ts';

import type { ComprehensionClauses } from '../index.ts';

/** Query expressions: a comprehension that also names, joins, sorts and groups. */
export interface QueryExpressions extends ComprehensionClauses {
	readonly 'query-expressions': true;
}
