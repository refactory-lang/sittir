export type * from './declaration.ts';

import type { Visibility } from '../index.ts';

/** Module visibility: an access level on a constant or an enum of a module. */
export interface ModuleVisibility extends Visibility {
	readonly 'module-visibility': true;
}
