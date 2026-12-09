export type * from './declaration.ts';

import type { DeclaratorLists } from '../declarator-lists/index.ts';

/** JavaScript bindings: `const`, `let` and `var`, several declarators, pattern declarations and field initializers. */
export interface JavaScriptBindings extends DeclaratorLists {
	readonly 'javascript-bindings': true;
}
