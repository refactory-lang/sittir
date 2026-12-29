export type * from './declaration.ts';

import type { Methods } from '../index.ts';
import type { AutoAccessors } from '../accessors/auto-accessors/index.ts';
import type { Indexers } from '../accessors/indexers/index.ts';
import type { Events } from '../accessors/events/index.ts';
import type { OperatorOverloading } from '../../operator-overloading/index.ts';

/** Explicit interface implementations: a member names the interface whose member it is. */
export interface ExplicitInterfaceImplementations extends Methods, AutoAccessors, Indexers, Events, OperatorOverloading {
	readonly 'explicit-interface-implementations': true;
}
