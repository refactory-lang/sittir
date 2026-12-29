export type * from './declaration.ts';

import type { Methods } from '../index.ts';
import type { Accessors } from '../accessors/index.ts';
import type { AutoAccessors } from '../accessors/auto-accessors/index.ts';
import type { Classes } from '../classes/index.ts';
import type { Destructors } from '../classes/destructors/index.ts';
import type { Indexers } from '../accessors/indexers/index.ts';
import type { Events } from '../accessors/events/index.ts';
import type { OperatorOverloading } from '../../operator-overloading/index.ts';

/** Expression-bodied members: a member's body is one expression, whose value it gives. */
export interface ExpressionBodiedMembers extends Methods, Accessors, AutoAccessors, Classes, Destructors, Indexers, Events, OperatorOverloading {
	readonly 'expression-bodied-members': true;
}
