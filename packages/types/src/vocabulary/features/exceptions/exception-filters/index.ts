export type * from './clause.ts';

import type { Exceptions } from '../index.ts';

/** Exception filters: a handler takes an exception only when a condition holds. */
export interface ExceptionFilters extends Exceptions {
	readonly 'exception-filters': true;
}
