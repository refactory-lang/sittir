export type * from './literal.ts';

/** Hexadecimal floats: a float written in base sixteen, with a power of two after `p`, as in `0x1.8p3`, which is 12. */
export interface HexadecimalFloats {
	readonly 'hexadecimal-floats': true;
}
