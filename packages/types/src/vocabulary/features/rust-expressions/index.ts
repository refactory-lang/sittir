export type * from './clause.ts';
export type * from './expression.ts';

/** Rust's expressions: block expressions, qualified-path calls, repeat arrays, and closures that move what they capture. */
export interface RustExpressions {
	readonly 'rust-expressions': true;
}
