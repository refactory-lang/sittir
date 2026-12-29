export type * from './declaration.ts';

import type { Enumerations } from '../index.ts';

/** Enum underlying types: an enumeration names the type that holds its values. */
export interface EnumUnderlyingTypes extends Enumerations {
	readonly 'enum-underlying-types': true;
}
