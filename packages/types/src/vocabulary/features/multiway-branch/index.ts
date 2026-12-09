export type * from './clause.ts';
export type * from './statement.ts';

/** Multiway branch: a switch on a value to the case one of whose labels it equals, or to the case labelled default. */
export interface MultiwayBranch {
	readonly 'multiway-branch': true;
}
