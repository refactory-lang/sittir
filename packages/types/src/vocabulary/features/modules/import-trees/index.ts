export type * from './declaration.ts';

import type { Modules } from '../index.ts';
import type { ImportBindings } from '../import-bindings/index.ts';
import type { PathAliases } from '../path-aliases/index.ts';

/** Import trees: several names imported through one shared path. */
export interface ImportTrees extends Modules, ImportBindings, PathAliases {
	readonly 'import-trees': true;
}
