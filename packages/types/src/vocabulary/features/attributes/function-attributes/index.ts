export type * from './declaration.ts';

import type { Attributes } from '../index.ts';

/** Function attributes: attributes on a function that is no member. */
export interface FunctionAttributes extends Attributes {
	readonly 'function-attributes': true;
}
