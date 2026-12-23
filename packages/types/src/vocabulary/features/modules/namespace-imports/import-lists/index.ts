export type * from './declaration.ts';

import type { NamespaceImports } from '../index.ts';

/** Import lists: one import statement lists several modules, so each binding names its own. */
export interface ImportLists extends NamespaceImports {
	readonly 'import-lists': true;
}
