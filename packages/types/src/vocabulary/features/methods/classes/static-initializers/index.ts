export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Static initializers: a block a class runs once, when it is set up. */
export interface StaticInitializers extends Classes {
	readonly 'static-initializers': true;
}
