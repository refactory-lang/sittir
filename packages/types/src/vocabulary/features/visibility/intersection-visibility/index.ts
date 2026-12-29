export type * from './access-level.ts';

import type { Visibility } from '../index.ts';
import type { ClassVisibility } from '../class-visibility/index.ts';

/** Intersection visibility: a level that admits only the readers two others share. */
export interface IntersectionVisibility extends Visibility, ClassVisibility {
	readonly 'intersection-visibility': true;
}
