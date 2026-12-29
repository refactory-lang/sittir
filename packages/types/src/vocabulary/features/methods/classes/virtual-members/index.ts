export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Virtual members: a member says that a derived class may override it. */
export interface VirtualMembers extends Classes {
	readonly 'virtual-members': true;
}
