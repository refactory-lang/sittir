export type * from './declaration.ts';

import type { Visibility } from '../index.ts';
import type { Interfaces } from '../../interfaces/index.ts';

/** Interface visibility: whether an interface is seen outside its package. */
export interface InterfaceVisibility extends Visibility, Interfaces {
	readonly 'interface-visibility': true;
}
