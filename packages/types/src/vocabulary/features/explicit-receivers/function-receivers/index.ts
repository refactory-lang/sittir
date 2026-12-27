export type * from './declaration.ts';

import type { ExplicitReceivers } from '../index.ts';

/** Function receivers: a function outside a type declares what it is called on. */
export interface FunctionReceivers extends ExplicitReceivers {
	readonly 'function-receivers': true;
}
