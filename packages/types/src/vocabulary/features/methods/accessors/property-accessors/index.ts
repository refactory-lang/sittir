export type * from './declaration.ts';

import type { Accessors } from '../index.ts';
import type { AutoAccessors } from '../auto-accessors/index.ts';

/** Property accessors: a property holds its accessors in one body. */
export interface PropertyAccessors extends Accessors, AutoAccessors {
	readonly 'property-accessors': true;
}
