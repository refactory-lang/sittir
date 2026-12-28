export type * from './literal.ts';

import type { LiteralSuffixes } from '../index.ts';

/** Octal suffixes: the type suffix on an octal literal. */
export interface OctalSuffixes extends LiteralSuffixes {
	readonly 'octal-suffixes': true;
}
