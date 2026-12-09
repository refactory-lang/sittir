export type * from './expression.ts';
export type * from './pattern.ts';

/** Declaration patterns: a pattern that tests a value's type and declares a variable bound to it, and the type test that takes one. */
export interface DeclarationPatterns {
	readonly 'declaration-patterns': true;
}
