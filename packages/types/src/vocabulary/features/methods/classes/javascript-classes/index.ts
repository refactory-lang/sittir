export type * from './clause.ts';
export type * from './declaration.ts';
export type * from './expression.ts';

import type { Classes } from '../index.ts';

/** JavaScript classes: class expressions, the `extends` clause, and fields with a value. */
export interface JavaScriptClasses extends Classes {
	readonly 'javascript-classes': true;
}
