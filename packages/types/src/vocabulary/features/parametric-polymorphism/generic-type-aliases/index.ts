export type * from './declaration.ts';

import type { ParametricPolymorphism } from '../index.ts';
import type { TypeAliases } from '../../type-aliases/index.ts';

/** Generic type aliases: a type alias takes type parameters. */
export interface GenericTypeAliases extends ParametricPolymorphism, TypeAliases {
	readonly 'generic-type-aliases': true;
}
