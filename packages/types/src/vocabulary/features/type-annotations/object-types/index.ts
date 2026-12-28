export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Object types: a type written out by its members, without a name. */
export interface ObjectTypes extends TypeAnnotations {
	readonly 'object-types': true;
}
