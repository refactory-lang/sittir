export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Primary constructors: a class or a struct takes its constructor's parameters in its head, and a class what it hands the class it extends. */
export interface PrimaryConstructors extends Classes {
	readonly 'primary-constructors': true;
}
