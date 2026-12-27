export type * from './expression.ts';

import type { Structs } from '../index.ts';

/** Struct literals: a struct value built from its type and its fields. */
export interface StructLiterals extends Structs {
	readonly 'struct-literals': true;
}
