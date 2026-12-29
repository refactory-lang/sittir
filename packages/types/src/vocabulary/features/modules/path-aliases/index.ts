export type * from './declaration.ts';

import type { Modules } from '../index.ts';
import type { ImportAliases } from '../import-aliases/index.ts';

/** Path aliases: an import gives a path a name of its own, or takes in a whole package by its name. */
export interface PathAliases extends Modules, ImportAliases {
	readonly 'path-aliases': true;
}
