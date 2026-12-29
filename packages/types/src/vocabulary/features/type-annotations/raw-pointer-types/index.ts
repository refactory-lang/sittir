export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';
import type { ReferenceTypes } from '../reference-types/index.ts';

/** Raw pointer types: a pointer the language neither checks nor frees. */
export interface RawPointerTypes extends TypeAnnotations, ReferenceTypes {
	readonly 'raw-pointer-types': true;
}
