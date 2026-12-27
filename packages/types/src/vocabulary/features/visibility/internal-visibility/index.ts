export type * from './access-level.ts';

import type { Visibility } from '../index.ts';

/** Internal visibility: a level that shows a declaration to its whole package and to nobody outside it. */
export interface InternalVisibility extends Visibility {
	readonly 'internal-visibility': true;
}
