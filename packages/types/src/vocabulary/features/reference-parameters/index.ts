export type * from './argument.ts';
export type * from './declaration.ts';

import type { Arguments } from '../arguments/index.ts';

/** Reference parameters: a parameter that names its argument's variable, to read it, to write it, or both, and the argument passed so. */
export interface ReferenceParameters extends Arguments {
	readonly 'reference-parameters': true;
}
