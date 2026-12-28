export type * from './element.ts';

import type { Structs } from '../index.ts';

/** Struct field initializers: a struct literal gives each field its value by name. */
export interface StructFieldInitializers extends Structs {
	readonly 'struct-field-initializers': true;
}
