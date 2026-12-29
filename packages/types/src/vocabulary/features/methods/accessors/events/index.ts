export type * from './declaration.ts';

import type { Accessors } from '../index.ts';
import type { ClassVisibility } from '../../../visibility/class-visibility/index.ts';
import type { FieldsAndModifiers } from '../../../fields-and-modifiers/index.ts';
import type { FieldDeclaratorLists } from '../../../declarator-lists/field-declarator-lists/index.ts';

/** Events: a member that others add their handlers to. */
export interface Events extends Accessors, ClassVisibility, FieldsAndModifiers, FieldDeclaratorLists {
	readonly events: true;
}
