export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';
import type { RawPointerTypes } from '../raw-pointer-types/index.ts';

/** Systems types: exclusive references, trait objects, abstract types, members of a type, foreign and unsafe function types, and the unit type. */
export interface SystemsTypes extends TypeAnnotations, RawPointerTypes {
	readonly 'systems-types': true;
}
