export type * from './declaration.ts';

import type { ExplicitOverrides } from '../index.ts';
import type { Accessors } from '../../../accessors/index.ts';

/** Accessor overrides: a getter or a setter marked as overriding the one it replaces. */
export interface AccessorOverrides extends ExplicitOverrides, Accessors {
	readonly 'accessor-overrides': true;
}
