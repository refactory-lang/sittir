export type * from './declaration.ts';

import type { ReadonlyMembers } from '../index.ts';

/** Readonly methods: a method marked as one that changes nothing. */
export interface ReadonlyMethods extends ReadonlyMembers {
	readonly 'readonly-methods': true;
}
