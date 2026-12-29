export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Primitive object types: a built-in type that every object is of. */
export interface PrimitiveObjectTypes extends TypeAnnotations {
	readonly 'primitive-object-types': true;
}
