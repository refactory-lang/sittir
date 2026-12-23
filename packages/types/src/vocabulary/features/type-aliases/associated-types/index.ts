export type * from './declaration.ts';
export type * from './element.ts';

import type { TypeAliases } from '../index.ts';
import type { Interfaces } from '../../interfaces/index.ts';
import type { WhereClauses } from '../../parametric-polymorphism/bounded-quantification/where-clauses/index.ts';

/** Associated types: a type an interface declares as a member, which each implementation binds. */
export interface AssociatedTypes extends TypeAliases, Interfaces, WhereClauses {
	readonly 'associated-types': true;
}
