export type * from './pattern.ts';

import type { PatternMatching } from '../pattern-matching/index.ts';

/** Type patterns: a pattern that a value of the type it names matches. */
export interface TypePatterns extends PatternMatching {
	readonly 'type-patterns': true;
}
