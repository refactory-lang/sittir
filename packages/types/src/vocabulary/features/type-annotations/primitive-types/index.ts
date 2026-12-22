export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Primitive types: the boolean type and the floating type built into the language, whether a keyword names them or a predeclared name does. */
export interface PrimitiveTypes extends TypeAnnotations {
	readonly 'primitive-types': true;
}
