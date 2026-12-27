export type * from './declaration.ts';

import type { Methods } from '../index.ts';

/** Static methods: a method called on the type, not on a value of it. */
export interface StaticMethods extends Methods {
	readonly 'static-methods': true;
}
