export type * from './clause.ts';
export type * from './statement.ts';

import type { GotoStatements } from '../goto-statements/index.ts';
import type { Modules } from '../modules/index.ts';
import type { MatchExpressions } from '../match-expressions/index.ts';

/** C#'s statements: pinned variables, jumps between the cases of a switch, the end of a generator, and imports for a whole program. */
export interface CsharpStatements extends GotoStatements, Modules, MatchExpressions {
	readonly 'csharp-statements': true;
}
