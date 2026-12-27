export type * from './expression.ts';

import type { TypeAnnotations } from '../index.ts';

/** Type assertions: an expression is taken to have a narrower type than its own. */
export interface TypeAssertions extends TypeAnnotations {
	readonly 'type-assertions': true;
}
