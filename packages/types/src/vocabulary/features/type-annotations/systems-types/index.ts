export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Systems types: raw pointers, exclusive references, trait objects, abstract types, members of a type, and the unit type. */
export interface SystemsTypes extends TypeAnnotations {
	readonly 'systems-types': true;
}
