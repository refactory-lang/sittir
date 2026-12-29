export type * from './expression.ts';

import type { Exceptions } from '../index.ts';

/** Throw expressions: a throw stands where an expression does. */
export interface ThrowExpressions extends Exceptions {
	readonly 'throw-expressions': true;
}
