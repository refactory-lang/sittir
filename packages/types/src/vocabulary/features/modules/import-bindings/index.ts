export type * from './declaration.ts';

import type { Modules } from '../index.ts';

/** Import bindings: an import declares names, each a declaration of its own. */
export interface ImportBindings extends Modules {
	readonly 'import-bindings': true;
}
