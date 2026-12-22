export type * from './declaration.ts';

import type { Modules } from '../index.ts';

/** Import aliases: one export or one item, imported under its own name or another. */
export interface ImportAliases extends Modules {
	readonly 'import-aliases': true;
}
