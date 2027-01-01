export type * from './declaration.ts';

import type { Modules } from '../index.ts';
import type { ImportBindings } from '../import-bindings/index.ts';

/** Wildcard imports: every public name of a module imported at once. */
export interface WildcardImports extends Modules, ImportBindings {
	readonly 'wildcard-imports': true;
}
