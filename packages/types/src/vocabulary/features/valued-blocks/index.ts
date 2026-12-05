export type * from './clause.ts';
export type * from './declaration.ts';
export type * from './expression.ts';
export type * from './statement.ts';

import type { RustExpressions } from '../rust-expressions/index.ts';
import type { ValuedBreaks } from '../valued-breaks/index.ts';

/** Valued blocks: a block whose trailing expression is its value, and a `break` that carries one. */
export interface ValuedBlocks extends RustExpressions, ValuedBreaks {
	readonly 'valued-blocks': true;
}
