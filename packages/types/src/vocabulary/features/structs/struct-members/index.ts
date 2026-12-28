export type * from './declaration.ts';

import type { Structs } from '../index.ts';

/** Struct members: a struct holds members of every kind a class does. */
export interface StructMembers extends Structs {
	readonly 'struct-members': true;
}
