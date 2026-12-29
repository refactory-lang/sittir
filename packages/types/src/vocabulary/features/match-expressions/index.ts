export type * from './pattern.ts';
export type * from './statement.ts';

import type { PatternCases } from '../pattern-cases/index.ts';

/** Match expressions: a statement that branches on a value by patterns and guards. */
export interface MatchExpressions extends PatternCases {
	readonly 'match-expressions': true;
}
