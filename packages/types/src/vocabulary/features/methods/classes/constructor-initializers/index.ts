export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Constructor initializers: a constructor's head calls another constructor. */
export interface ConstructorInitializers extends Classes {
	readonly 'constructor-initializers': true;
}
