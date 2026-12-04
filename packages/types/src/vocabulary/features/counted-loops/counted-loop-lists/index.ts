export type * from './statement.ts';

import type { CountedLoops } from '../index.ts';

/** Counted loop lists: a counted loop that initializes and updates several expressions. */
export interface CountedLoopLists extends CountedLoops {
	readonly 'counted-loop-lists': true;
}
