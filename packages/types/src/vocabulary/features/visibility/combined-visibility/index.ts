export type * from './access-level.ts';

import type { Visibility } from '../index.ts';
import type { ClassVisibility } from '../class-visibility/index.ts';

/** Combined visibility: a level that is the union or the intersection of two others. */
export interface CombinedVisibility extends Visibility, ClassVisibility {
	readonly 'combined-visibility': true;
}
