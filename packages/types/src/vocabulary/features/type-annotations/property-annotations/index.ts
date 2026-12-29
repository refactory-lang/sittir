export type * from './declaration.ts';

import type { TypeAnnotations } from '../index.ts';
import type { AutoAccessors } from '../../methods/accessors/auto-accessors/index.ts';

/** Property annotations: the type a property holds. */
export interface PropertyAnnotations extends TypeAnnotations, AutoAccessors {
	readonly 'property-annotations': true;
}
