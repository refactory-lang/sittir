export type * from './clause.ts';
export type * from './declaration.ts';
export type * from './expression.ts';
export type * from './type.ts';

/** Go's declarations: identifier lists, results, type definitions, field tags and declaration lists. */
export interface GoDeclarations {
	readonly 'go-declarations': true;
}
