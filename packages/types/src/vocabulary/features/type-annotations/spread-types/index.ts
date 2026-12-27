export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Spread types: the types of a tuple or a type parameter stand one by one among others. */
export interface SpreadTypes extends TypeAnnotations {
	readonly 'spread-types': true;
}
