export type * from './declaration.ts';

import type { Attributes } from '../index.ts';

/** Class attributes: an attribute on a class, or on a constructor, a method or a property it holds. */
export interface ClassAttributes extends Attributes {
	readonly 'class-attributes': true;
}
