export type * from './pattern.ts';

import type { DeclarationPatterns } from '../declaration-patterns/index.ts';

/** Java's patterns: a type pattern whose variable is final. */
export interface JavaPatterns extends DeclarationPatterns {
	readonly 'java-patterns': true;
}
