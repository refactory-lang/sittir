export type * from './expression.ts';

import type { NewExpressions } from '../index.ts';

/** Object initializers: a construction sets members of the object it made. */
export interface ObjectInitializers extends NewExpressions {
	readonly 'object-initializers': true;
}
