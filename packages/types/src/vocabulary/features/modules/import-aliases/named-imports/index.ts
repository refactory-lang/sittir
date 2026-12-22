export type * from './declaration.ts';
export type * from './statement.ts';

import type { ImportAliases } from '../index.ts';

/** Named imports: exports of the module an import names, each imported under its own name or another. */
export interface NamedImports extends ImportAliases {
	readonly 'named-imports': true;
}
