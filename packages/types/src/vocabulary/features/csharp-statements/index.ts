export type * from './clause.ts';
export type * from './statement.ts';

import type { GotoStatements } from '../goto-statements/index.ts';
import type { Modules } from '../modules/index.ts';
import type { PatternCases } from '../pattern-cases/index.ts';

/** C#'s statements: pinned variables, jumps between the cases of a switch, the end of a generator, and imports for a whole program. */
export interface CsharpStatements extends GotoStatements, Modules, PatternCases {
	readonly 'csharp-statements': true;
}
