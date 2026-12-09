export type * from './declaration.ts';

import type { Enumerations } from '../enumerations/index.ts';
import type { InterfaceConformance } from '../interface-conformance/index.ts';

/** Enum conformance: an enumeration declares the interfaces it implements. */
export interface EnumConformance extends Enumerations, InterfaceConformance {
	readonly 'enum-conformance': true;
}
