export type * from './declaration.ts';

import type { DeclaratorLists } from '../index.ts';

/** Constant bindings: a variable that is assigned once, where it is declared. */
export interface ConstantBindings extends DeclaratorLists {
	readonly 'constant-bindings': true;
}
