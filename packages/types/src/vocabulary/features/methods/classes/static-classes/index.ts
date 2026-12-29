export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Static classes: a class that takes no instance of its own or of the class around it. */
export interface StaticClasses extends Classes {
	readonly 'static-classes': true;
}
