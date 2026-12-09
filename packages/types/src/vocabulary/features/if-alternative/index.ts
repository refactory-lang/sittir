export type * from './statement.ts';

/** If alternatives: the statements an `if` runs when its condition fails, an `else` block's or the `if` an `else if` holds. */
export interface IfAlternative {
	readonly 'if-alternative': true;
}
