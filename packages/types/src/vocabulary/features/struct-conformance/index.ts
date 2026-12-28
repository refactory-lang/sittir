export type * from './declaration.ts';

import type { Structs } from '../structs/index.ts';
import type { InterfaceConformance } from '../interface-conformance/index.ts';

/** Struct conformance: a struct declares the interfaces it implements. */
export interface StructConformance extends Structs, InterfaceConformance {
	readonly 'struct-conformance': true;
}
