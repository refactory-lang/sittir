export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Multiple inheritance: a class extends any number of classes, and hands keyword arguments to what makes it. */
export interface MultipleInheritance extends Classes {
	readonly 'multiple-inheritance': true;
}
