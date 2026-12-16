export type * from './clause.ts';
export type * from './declaration.ts';
export type * from './statement.ts';

/** Go's statements: type switches, range clauses, several results, goroutines, channel sends and select. */
export interface GoStatements {
	readonly 'go-statements': true;
}
