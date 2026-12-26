export type * from './declaration.ts';

import type { Attributes } from '../index.ts';

/** Type attributes: an attribute on an interface or an enum. */
export interface TypeAttributes extends Attributes {
	readonly 'type-attributes': true;
}
