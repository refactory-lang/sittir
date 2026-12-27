export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Primitive void types: the type of a function that gives no value. */
export interface PrimitiveVoidTypes extends TypeAnnotations {
	readonly 'primitive-void-types': true;
}
