export type * from './expression.ts';

/** Increment and decrement: an operator adds one to a variable, or takes one away. */
export interface IncrementDecrement {
	readonly 'increment-decrement': true;
}
