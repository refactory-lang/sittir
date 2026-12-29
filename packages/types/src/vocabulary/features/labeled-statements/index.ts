export type * from './statement.ts';

/** Labeled statements: a statement named by a label, for `break` and `continue` to name. */
export interface LabeledStatements {
	readonly 'labeled-statements': true;
}
