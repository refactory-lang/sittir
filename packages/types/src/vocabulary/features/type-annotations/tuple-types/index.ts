export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Tuple types: the type of a fixed number of values, each with its own type. */
export interface TupleTypes extends TypeAnnotations {
	readonly 'tuple-types': true;
}
