export type * from './clause.ts';
export type * from './statement.ts';

import type { Modules } from '../index.ts';

/** Java's modules: the directives of a module declaration, and the import of a whole module. */
export interface JavaModules extends Modules {
	readonly 'java-modules': true;
}
