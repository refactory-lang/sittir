export type * from './declaration.ts';

import type { AbstractClasses } from '../index.ts';
import type { FieldsAndModifiers } from '../../../../fields-and-modifiers/index.ts';

/** Abstract fields: a class declares a field that its derived classes write. */
export interface AbstractFields extends AbstractClasses, FieldsAndModifiers {
	readonly 'abstract-fields': true;
}
