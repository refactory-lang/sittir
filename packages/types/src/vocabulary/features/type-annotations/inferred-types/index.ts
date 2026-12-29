export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Inferred types: a declaration writes that its type is the one its value has. */
export interface InferredTypes extends TypeAnnotations {
	readonly 'inferred-types': true;
}
