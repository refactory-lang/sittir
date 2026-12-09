export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Final classes: a class no class extends, and a method no subclass overrides. */
export interface FinalClasses extends Classes {
	readonly 'final-classes': true;
}
