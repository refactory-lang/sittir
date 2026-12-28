export type * from './declaration.ts';

import type { Accessors } from '../index.ts';
import type { AccessorSignatures } from '../accessor-signatures/index.ts';

/** Named accessors: an accessor states the name of the property it reads or writes, and a setter the parameter it takes. */
export interface NamedAccessors extends Accessors, AccessorSignatures {
	readonly 'named-accessors': true;
}
