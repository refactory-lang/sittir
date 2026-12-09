export type * from './statement.ts';

/** Explicit fallthrough: a statement that ends a case by passing control to the next case's statements. */
export interface ExplicitFallthrough {
	readonly 'explicit-fallthrough': true;
}
