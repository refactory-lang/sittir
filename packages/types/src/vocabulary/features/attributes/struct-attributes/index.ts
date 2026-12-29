export type * from './declaration.ts';

import type { Attributes } from '../index.ts';

/** Struct attributes: attributes on a struct. */
export interface StructAttributes extends Attributes {
	readonly 'struct-attributes': true;
}
