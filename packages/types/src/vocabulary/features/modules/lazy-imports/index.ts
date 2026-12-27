export type * from './statement.ts';

import type { Modules } from '../index.ts';

/** Lazy imports: an import that loads its module only when one of its names is first used. */
export interface LazyImports extends Modules {
	readonly 'lazy-imports': true;
}
