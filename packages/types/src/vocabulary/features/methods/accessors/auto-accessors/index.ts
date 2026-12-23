export type * from './declaration.ts';

import type { Accessors } from '../index.ts';

/** Auto-accessors: a property whose getter and setter the language writes over a field it keeps. */
export interface AutoAccessors extends Accessors {
	readonly 'auto-accessors': true;
}
