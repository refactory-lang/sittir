export type * from './attribute.ts';

import type { Attributes } from '../index.ts';

/** Attribute arguments: an attribute's parsed argument list. */
export interface AttributeArguments extends Attributes {
	readonly 'attribute-arguments': true;
}
