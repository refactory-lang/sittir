export type * from './identifier.ts';

import type { Classes } from '../index.ts';

/** Superclass references: an expression that names the superclass's part of the current instance. */
export interface SuperclassReferences extends Classes {
	readonly 'superclass-references': true;
}
