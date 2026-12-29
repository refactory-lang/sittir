export type * from './attribute.ts';

import type { Attributes } from '../index.ts';

/** Attribute targets: a list of attributes says which part of the declaration it is on. */
export interface AttributeTargets extends Attributes {
	readonly 'attribute-targets': true;
}
