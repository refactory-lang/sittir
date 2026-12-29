export type * from './declaration.ts';

import type { Visibility } from '../index.ts';

/** Struct visibility: an access level on a struct. */
export interface StructVisibility extends Visibility {
	readonly 'struct-visibility': true;
}
