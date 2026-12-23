export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Primitive string types: a string type built into the language. */
export interface PrimitiveStringTypes extends TypeAnnotations {
	readonly 'primitive-string-types': true;
}
