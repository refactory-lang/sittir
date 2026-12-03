export type * from './declaration.ts';

import type { ModuleDeclarations } from '../index.ts';

/** Open modules: a module that opens all of its packages to reflection at run time. */
export interface OpenModules extends ModuleDeclarations {
	readonly 'open-modules': true;
}
