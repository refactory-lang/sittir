export type * from './clause.ts';
export type * from './declaration.ts';
export type * from './expression.ts';
export type * from './type.ts';

import type { Visibility } from '../visibility/index.ts';

/** Go's declarations: identifier lists, results, type definitions, field tags and declaration lists. */
export interface GoDeclarations extends Visibility {
	readonly 'go-declarations': true;
}
