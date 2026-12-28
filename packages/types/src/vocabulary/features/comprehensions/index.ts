export type * from './expression.ts';

import type { ComprehensionClauses } from '../comprehension-clauses/index.ts';

/** Comprehensions: a collection built by iterating and filtering in one expression. */
export interface Comprehensions extends ComprehensionClauses {
	readonly comprehensions: true;
}
