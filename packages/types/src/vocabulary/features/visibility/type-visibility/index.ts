export type * from './declaration.ts';

import type { Enumerations } from '../../enumerations/index.ts';
import type { Records } from '../../methods/classes/records/index.ts';
import type { ClassVisibility } from '../class-visibility/index.ts';
import type { InterfaceVisibility } from '../interface-visibility/index.ts';
import type { Visibility } from '../index.ts';

/** Type visibility: an access level on a class, an interface or an enum. */
export interface TypeVisibility extends Visibility, ClassVisibility, Enumerations, InterfaceVisibility, Records {
	readonly 'type-visibility': true;
}
