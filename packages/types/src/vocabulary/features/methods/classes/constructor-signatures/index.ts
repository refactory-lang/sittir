export type * from './declaration.ts';

import type { Classes } from '../index.ts';
import type { MethodSignatures } from '../../method-signatures/index.ts';

/** Constructor signatures: a constructor declared without a body, as an overload or in an ambient class. */
export interface ConstructorSignatures extends Classes, MethodSignatures {
	readonly 'constructor-signatures': true;
}
