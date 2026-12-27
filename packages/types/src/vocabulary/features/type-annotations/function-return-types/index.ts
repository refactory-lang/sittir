export type * from './declaration.ts';
export type * from './expression.ts';

import type { TypeAnnotations } from '../index.ts';

/** Function return types: a function states the type of its one result. */
export interface FunctionReturnTypes extends TypeAnnotations {
	readonly 'function-return-types': true;
}
