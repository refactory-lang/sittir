export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Sized array types: the length of an array is part of its type. */
export interface SizedArrayTypes extends TypeAnnotations {
	readonly 'sized-array-types': true;
}
