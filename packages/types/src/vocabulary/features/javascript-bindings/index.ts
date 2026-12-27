export type * from './declaration.ts';

import type { DeclaratorLists } from '../declarator-lists/index.ts';

/** JavaScript bindings: `var`, whose variable belongs to the whole function. */
export interface JavaScriptBindings extends DeclaratorLists {
	readonly 'javascript-bindings': true;
}
