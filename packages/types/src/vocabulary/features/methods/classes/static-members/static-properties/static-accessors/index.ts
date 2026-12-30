export type * from './declaration.ts';

import type { StaticProperties } from '../index.ts';
import type { Accessors } from '../../../../accessors/index.ts';

/** Static accessors: a getter or a setter that belongs to the class. */
export interface StaticAccessors extends StaticProperties, Accessors {
	readonly 'static-accessors': true;
}
