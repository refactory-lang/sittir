export type * from './declaration.ts';
export type * from './expression.ts';
export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Static types: casts, list types, primitive types, and the type a field states. */
export interface StaticTypes extends TypeAnnotations {
	readonly 'static-types': true;
}
