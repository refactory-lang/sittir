export type * from './declaration.ts';

import type { Classes } from '../index.ts';
import type { PrimaryConstructors } from '../primary-constructors/index.ts';

/** Records: a class declared by its components, from which the language derives its fields, its constructor and its accessors. */
export interface Records extends Classes, PrimaryConstructors {
	readonly records: true;
}
