export type * from './declaration.ts';
export type * from './expression.ts';

import type { TypeAnnotations } from '../index.ts';

/** Non-null assertions: asserting that a value, or a variable before its assignment, is not null. */
export interface NonNullAssertions extends TypeAnnotations {
	readonly 'non-null-assertions': true;
}
