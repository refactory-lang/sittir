export type * from './statement.ts';

import type { Attributes } from '../index.ts';

/** Standalone attributes: an attribute that stands among a file's statements, on no declaration. */
export interface StandaloneAttributes extends Attributes {
	readonly 'standalone-attributes': true;
}
