export type * from './access-level.ts';

import type { Visibility } from '../index.ts';
import type { ClassVisibility } from '../class-visibility/index.ts';

/** Union visibility: a level that admits the readers of either of two others. */
export interface UnionVisibility extends Visibility, ClassVisibility {
	readonly 'union-visibility': true;
}
