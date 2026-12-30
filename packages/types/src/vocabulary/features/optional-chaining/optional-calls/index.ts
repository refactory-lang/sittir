export type * from './expression.ts';

import type { OptionalChaining } from '../index.ts';

/** Optional calls: a call that yields nothing when what it calls is null. */
export interface OptionalCalls extends OptionalChaining {
	readonly 'optional-calls': true;
}
