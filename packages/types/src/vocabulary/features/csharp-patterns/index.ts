export type * from './pattern.ts';

import type { ConstructorPatterns } from '../constructor-patterns/index.ts';
import type { Destructuring } from '../destructuring/index.ts';

/** C#'s patterns: the comparisons, the conjunction and the negation of patterns, and the name a structured pattern binds. */
export interface CsharpPatterns extends ConstructorPatterns, Destructuring {
	readonly 'csharp-patterns': true;
}
