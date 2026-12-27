export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Intersection types: a value has every one of several types. */
export interface IntersectionTypes extends TypeAnnotations {
	readonly 'intersection-types': true;
}
