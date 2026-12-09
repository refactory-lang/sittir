export type * from './declaration.ts';

import type { DeclaratorLists } from '../index.ts';

/** Field declarator lists: one field declaration that declares several fields, each by its own declarator. */
export interface FieldDeclaratorLists extends DeclaratorLists {
	readonly 'field-declarator-lists': true;
}
