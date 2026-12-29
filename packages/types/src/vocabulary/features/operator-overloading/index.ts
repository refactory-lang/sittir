export type * from './declaration.ts';

import type { Methods } from '../methods/index.ts';

/** Operator overloading: operators a type defines for its own values. */
export interface OperatorOverloading extends Methods {
	readonly 'operator-overloading': true;
}
