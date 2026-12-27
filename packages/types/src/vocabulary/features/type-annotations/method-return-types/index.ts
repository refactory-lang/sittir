export type * from './declaration.ts';

import type { TypeAnnotations } from '../index.ts';

/** Method return types: a method states the type of its one result. */
export interface MethodReturnTypes extends TypeAnnotations {
	readonly 'method-return-types': true;
}
