export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Reference types: the type of a reference to a value, or of a pointer to one. */
export interface ReferenceTypes extends TypeAnnotations {
	readonly 'reference-types': true;
}
