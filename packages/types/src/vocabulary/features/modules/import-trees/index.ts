export type * from './clause.ts';
export type * from './declaration.ts';

import type { Modules } from '../index.ts';

/** Import trees: several names imported through one shared path, and a whole package taken in by its name. */
export interface ImportTrees extends Modules {
	readonly 'import-trees': true;
}
