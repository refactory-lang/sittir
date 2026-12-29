export type * from './declaration.ts';

import type { ForeignFunctions } from '../index.ts';
import type { ModuleDeclarations } from '../../../modules/module-declarations/index.ts';

/** Foreign modules: a group of declarations that another language defines, and the interface they are called by. */
export interface ForeignModules extends ForeignFunctions, ModuleDeclarations {
	readonly 'foreign-modules': true;
}
