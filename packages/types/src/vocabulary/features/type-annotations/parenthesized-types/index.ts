export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Parenthesized types: a type in parentheses. */
export interface ParenthesizedTypes extends TypeAnnotations {
	readonly 'parenthesized-types': true;
}
