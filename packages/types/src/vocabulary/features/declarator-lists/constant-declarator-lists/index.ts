export type * from './declaration.ts';

import type { DeclaratorLists } from '../index.ts';

/** Constant declarator lists: one constant declaration that declares several constants, each by its own declarator. */
export interface ConstantDeclaratorLists extends DeclaratorLists {
	readonly 'constant-declarator-lists': true;
}
