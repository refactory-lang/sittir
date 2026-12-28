export type * from './expression.ts';

/** Unsigned shift: a right shift that fills with zeros, and its assignment. */
export interface UnsignedShift {
	readonly 'unsigned-shift': true;
}
