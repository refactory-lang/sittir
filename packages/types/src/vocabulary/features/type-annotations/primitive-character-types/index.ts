export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Primitive character types: a type of single characters built into the language. */
export interface PrimitiveCharacterTypes extends TypeAnnotations {
	readonly 'primitive-character-types': true;
}
