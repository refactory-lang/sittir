export type * from './declaration.ts';
export type * from './expression.ts';
export type * from './statement.ts';

import type { OperatorOverloading } from '../operator-overloading/index.ts';

/** Checked arithmetic: whether an operation that overflows its type throws. */
export interface CheckedArithmetic extends OperatorOverloading {
	readonly 'checked-arithmetic': true;
}
