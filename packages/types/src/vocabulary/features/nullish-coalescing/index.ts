export type * from './expression.ts';

/** Nullish coalescing: an operator gives its right side where the left one is null. */
export interface NullishCoalescing {
	readonly 'nullish-coalescing': true;
}
