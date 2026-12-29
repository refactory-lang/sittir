export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Destructors: what runs when an object ends. */
export interface Destructors extends Classes {
	readonly destructors: true;
}
