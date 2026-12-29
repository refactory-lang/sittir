export type * from './declaration.ts';
export type * from './element.ts';

import type { TypeAliases } from '../index.ts';
import type { Interfaces } from '../../interfaces/index.ts';
import type { ItemWhereClauses } from '../../parametric-polymorphism/where-clauses/item-where-clauses/index.ts';

/** Associated types: a type an interface declares as a member, which each implementation binds. */
export interface AssociatedTypes extends TypeAliases, Interfaces, ItemWhereClauses {
	readonly 'associated-types': true;
}
