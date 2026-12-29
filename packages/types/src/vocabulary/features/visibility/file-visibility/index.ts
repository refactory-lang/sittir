export type * from './access-level.ts';

import type { Visibility } from '../index.ts';

/** File visibility: a level that shows a declaration to its own file only. */
export interface FileVisibility extends Visibility {
	readonly 'file-visibility': true;
}
