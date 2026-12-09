export type * from './statement.ts';

/** Selection initializers: a statement an `if` or a `switch` runs before it tests its condition, scoped to the statement. */
export interface SelectionInitializers {
	readonly 'selection-initializers': true;
}
