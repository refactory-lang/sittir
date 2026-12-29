export type * from './declaration.ts';

import type { Accessors } from '../index.ts';
import type { ClassVisibility } from '../../../visibility/class-visibility/index.ts';

/** Indexers: a member read and written by an index. */
export interface Indexers extends Accessors, ClassVisibility {
	readonly indexers: true;
}
