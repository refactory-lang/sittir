export type * from './clause.ts';
export type * from './element.ts';
export type * from './statement.ts';

/** Python's statements: `elif`, `del`, `else` on loops, and the resources a `with` opens. */
export interface PythonStatements {
	readonly 'python-statements': true;
}
