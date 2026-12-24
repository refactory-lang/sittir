export type * from './attribute.ts';

import type { Attributes } from '../attributes/index.ts';

/** Decorators: an attribute whose content is an expression that is no name. */
export interface Decorators extends Attributes {
	readonly 'decorators': true;
}
