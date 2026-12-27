export type * from './expression.ts';

import type { Classes } from '../index.ts';

/** New expressions: an operator that makes an instance of a class. */
export interface NewExpressions extends Classes {
	readonly 'new-expressions': true;
}
