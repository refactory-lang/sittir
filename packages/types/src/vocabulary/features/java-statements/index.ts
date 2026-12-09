export type * from './clause.ts';
export type * from './statement.ts';

/** Java's statements: a try-with-resources with handlers and a finalizer, and a switch's arrow case, which runs its body alone. */
export interface JavaStatements {
	readonly 'java-statements': true;
}
