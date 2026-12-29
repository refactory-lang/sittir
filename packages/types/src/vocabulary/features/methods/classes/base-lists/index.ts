export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Base lists: a class lists what it derives from in one list, which doesn't say which entry is a class and which an interface. */
export interface BaseLists extends Classes {
	readonly 'base-lists': true;
}
