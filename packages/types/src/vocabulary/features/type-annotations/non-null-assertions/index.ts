export type * from './expression.ts';

import type { TypeAnnotations } from '../index.ts';

/** Non-null assertions: asserting that a value is not null. */
export interface NonNullAssertions extends TypeAnnotations {
	readonly 'non-null-assertions': true;
}
