export type * from './declaration.ts';
export type * from './statement.ts';

import type { Modules } from '../index.ts';

/** Import paths: an import names what it brings by the path to it, `a.b.C` and `a.b.*`. */
export interface ImportPaths extends Modules {
	readonly 'import-paths': true;
}
