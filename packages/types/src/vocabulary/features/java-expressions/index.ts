export type * from './type.ts';
export type * from './expression.ts';

import type { ArrayDimensions } from '../array-dimensions/index.ts';

/** Java's expressions: an anonymous class's body and annotations, the annotations an element value's list holds, and a length with annotations of its own. */
export interface JavaExpressions extends ArrayDimensions {
	readonly 'java-expressions': true;
}
