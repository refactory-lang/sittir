export type * from './declaration.ts';

import type { Attributes } from '../index.ts';

/** Field attributes: an attribute on a field or a parameter. */
export interface FieldAttributes extends Attributes {
	readonly 'field-attributes': true;
}
