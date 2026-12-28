export type * from './declaration.ts';

import type { Accessors } from '../index.ts';
import type { AccessorSignatures } from '../accessor-signatures/index.ts';

/** Abstract accessors: a signature names the parameter its setter takes, and an abstract class declares a getter or a setter that its derived classes write. */
export interface AbstractAccessors extends Accessors, AccessorSignatures {
	readonly 'abstract-accessors': true;
}
