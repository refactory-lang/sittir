export type * from './declaration.ts';

import type { Attributes } from '../index.ts';

/** Enum member attributes: an attribute on an enum's member or a type parameter. */
export interface EnumMemberAttributes extends Attributes {
	readonly 'enum-member-attributes': true;
}
