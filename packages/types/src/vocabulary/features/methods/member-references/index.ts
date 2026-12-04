export type * from './expression.ts';

import type { Methods } from '../index.ts';

/** Member references: a method or a constructor named as a value, without calling it. */
export interface MemberReferences extends Methods {
	readonly 'member-references': true;
}
