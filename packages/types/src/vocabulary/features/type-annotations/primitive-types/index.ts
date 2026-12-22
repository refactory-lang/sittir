export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Primitive types: the boolean and floating types a language reserves names for, so a name written there is never a declared type's. */
export interface PrimitiveTypes extends TypeAnnotations {
	readonly 'primitive-types': true;
}
