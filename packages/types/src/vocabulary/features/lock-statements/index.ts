export type * from './statement.ts';

/** Lock statements: a block that runs while it holds an object's lock. */
export interface LockStatements {
	readonly 'lock-statements': true;
}
