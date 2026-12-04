export type * from './statement.ts';

/** Java's statements: a try-with-resources with handlers and a finalizer. */
export interface JavaStatements {
	readonly 'java-statements': true;
}
