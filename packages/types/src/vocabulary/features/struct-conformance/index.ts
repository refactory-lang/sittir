export type * from './declaration.ts';

import type { Structs } from '../structs/index.ts';

/** Struct conformance: a struct declares the interfaces it implements. */
export interface StructConformance extends Structs {
	readonly 'struct-conformance': true;
}
