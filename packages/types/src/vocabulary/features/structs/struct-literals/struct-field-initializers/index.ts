export type * from './element.ts';

import type { StructLiterals } from '../index.ts';

/** Struct field initializers: a struct literal gives each field its value by name. */
export interface StructFieldInitializers extends StructLiterals {
	readonly 'struct-field-initializers': true;
}
