export type * from './declaration.ts';

import type { Records } from '../methods/classes/records/index.ts';
import type { ClassVisibility } from '../visibility/class-visibility/index.ts';

/** Java's declarations: modifiers, permitted subtypes, a record's components, attributes on variables and modules, enum constants' arguments and bodies, compact constructors, annotation interfaces with their members' default values, and receivers with a qualifier. */
export interface JavaDeclarations extends ClassVisibility, Records {
	readonly 'java-declarations': true;
}
