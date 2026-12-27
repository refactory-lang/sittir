export type * from './declaration.ts';

import type { StaticMembers } from '../index.ts';

/** Static properties: a property, an accessor or a field's signature that belongs to the class. */
export interface StaticProperties extends StaticMembers {
	readonly 'static-properties': true;
}
