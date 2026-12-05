export type * from './clause.ts';

import type { Modules } from '../index.ts';

/** Java's modules: the directives of a module declaration. */
export interface JavaModules extends Modules {
	readonly 'java-modules': true;
}
