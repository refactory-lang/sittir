export type * from './declaration.ts';
export type * from './expression.ts';
export type * from './macro.ts';
export type * from './pattern.ts';
export type * from './type.ts';

/** Syntactic metaprogramming: macros that rewrite the syntax they are given. */
export interface SyntacticMetaprogramming {
	readonly 'syntactic-metaprogramming': true;
}
