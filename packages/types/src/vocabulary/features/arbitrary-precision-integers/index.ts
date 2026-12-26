export type * from './literal.ts';
export type * from './type.ts';

/** Arbitrary-precision integers: an integer type of no fixed width, and its literals. */
export interface ArbitraryPrecisionIntegers {
	readonly 'arbitrary-precision-integers': true;
}
