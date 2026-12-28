export type * from './expression.ts';

import type { NullishCoalescing } from '../index.ts';

/** Coalescing assignment: a variable is assigned where it is null. */
export interface CoalescingAssignment extends NullishCoalescing {
	readonly 'coalescing-assignment': true;
}
