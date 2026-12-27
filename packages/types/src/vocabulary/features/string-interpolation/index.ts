export type * from './expression.ts';

/** String interpolation: an expression stands inside a string. */
export interface StringInterpolation {
	readonly 'string-interpolation': true;
}
