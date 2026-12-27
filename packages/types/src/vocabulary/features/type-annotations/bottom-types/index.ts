export type * from './type.ts';

import type { TypeAnnotations } from '../index.ts';

/** Bottom types: the type that has no value. */
export interface BottomTypes extends TypeAnnotations {
	readonly 'bottom-types': true;
}
