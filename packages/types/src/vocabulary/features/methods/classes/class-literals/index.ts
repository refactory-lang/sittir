export type * from './literal.ts';

import type { Classes } from '../index.ts';

/** Class literals: a type named as a value, the class object it stands for (`String.class`). */
export interface ClassLiterals extends Classes {
	readonly 'class-literals': true;
}
