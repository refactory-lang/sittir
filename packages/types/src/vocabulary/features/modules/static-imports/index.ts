export type * from './statement.ts';

import type { Modules } from '../index.ts';

/** Static imports: an import of a type's static members, used by their own names. */
export interface StaticImports extends Modules {
	readonly 'static-imports': true;
}
