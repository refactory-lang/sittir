export type * from './expression.ts';

/** Composite literals: a literal names its type, then lists its elements. */
export interface CompositeLiterals {
	readonly 'composite-literals': true;
}
