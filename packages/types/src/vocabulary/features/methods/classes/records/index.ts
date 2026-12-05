export type * from './declaration.ts';

import type { Classes } from '../index.ts';

/** Records: a class declared by its components, from which the language derives its fields, its constructor and its accessors. */
export interface Records extends Classes {
	readonly records: true;
}
