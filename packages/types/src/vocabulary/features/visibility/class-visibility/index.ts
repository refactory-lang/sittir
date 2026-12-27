export type * from './access-level.ts';
export type * from './declaration.ts';

import type { Visibility } from '../index.ts';

/** Class visibility: an access level on a class member. */
export interface ClassVisibility extends Visibility {
	readonly 'class-visibility': true;
}
