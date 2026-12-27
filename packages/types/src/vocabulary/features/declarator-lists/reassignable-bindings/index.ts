export type * from './declaration.ts';

import type { DeclaratorLists } from '../index.ts';

/** Reassignable bindings: a keyword of its own marks a variable that may be assigned again. */
export interface ReassignableBindings extends DeclaratorLists {
	readonly 'reassignable-bindings': true;
}
