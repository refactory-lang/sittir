export type * from './literal.ts';

/** Legacy octals: an octal integer written with a bare leading zero, beside the `0o` notation, as Go's `0600`. */
export interface LegacyOctals {
	readonly 'legacy-octals': true;
}
