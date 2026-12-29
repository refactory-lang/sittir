export type * from './declaration.ts';
export type * from './type.ts';

import type { ArrayCreationExpressions } from '../array-creation-expressions/index.ts';

/** Array dimensions: brackets that stand apart from the element type, one item for each pair, as in `int a[][]` and `int f()[]`, and the attributes of a pair, as in `int @A []`. */
export interface ArrayDimensions extends ArrayCreationExpressions {
	readonly 'array-dimensions': true;
}
