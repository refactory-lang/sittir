export type * from './declaration.ts';

import type { Structs } from '../index.ts';
import type { GoDeclarations } from '../../go-declarations/index.ts';

/** Struct embedding: a struct holds a type without a name for the field, and takes in that type's fields and methods. */
export interface StructEmbedding extends Structs, GoDeclarations {
	readonly 'struct-embedding': true;
}
