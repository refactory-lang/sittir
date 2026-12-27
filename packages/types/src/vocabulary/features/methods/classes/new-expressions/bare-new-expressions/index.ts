export type * from './expression.ts';

import type { NewExpressions } from '../index.ts';

/** Bare new expressions: an instance made without an argument list. */
export interface BareNewExpressions extends NewExpressions {
	readonly 'bare-new-expressions': true;
}
