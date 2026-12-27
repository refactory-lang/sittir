export type * from './declaration.ts';

import type { Visibility } from '../index.ts';

/** Top-level visibility: functions, variables, structs and type aliases of a module state who may use them. */
export interface TopLevelVisibility extends Visibility {
	readonly 'top-level-visibility': true;
}
