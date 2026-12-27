export type * from './type.ts';

import type { TypeAlgebra } from '../index.ts';

/** Mapped types: an object type whose members are computed from a set of keys, each optional or readonly as the type states. */
export interface MappedTypes extends TypeAlgebra {
	readonly 'mapped-types': true;
}
