export type * from './clause.ts';
export type * from './element.ts';
export type * from './expression.ts';

import type { Comprehensions } from '../index.ts';

/** Query expressions: a comprehension that also names, joins, sorts and groups. */
export interface QueryExpressions extends Comprehensions {
	readonly 'query-expressions': true;
}
