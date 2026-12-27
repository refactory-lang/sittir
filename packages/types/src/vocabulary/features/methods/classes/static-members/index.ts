export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Static members: a field that belongs to the class, not to its instances. */
export interface StaticMembers extends Classes {
	readonly 'static-members': true;
}
