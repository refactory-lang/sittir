export type * from './declaration.ts';

import type { Modules } from '../index.ts';

/** Namespace imports: a whole module bound to one name. */
export interface NamespaceImports extends Modules {
	readonly 'namespace-imports': true;
}
