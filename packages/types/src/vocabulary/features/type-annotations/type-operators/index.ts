export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Type operators: an operator before a type makes another type of it. */
export interface TypeOperators extends TypeAnnotations {
	readonly 'type-operators': true;
}
