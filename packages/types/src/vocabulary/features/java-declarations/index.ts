export type * from './declaration.ts';

import type { ClassVisibility } from '../visibility/class-visibility/index.ts';

/** Java's declarations: modifiers, permitted subtypes, attributes on variables, constants and modules, enum constants' arguments and bodies, compact constructors, annotation interfaces with their members' default values, and receivers with a qualifier. */
export interface JavaDeclarations extends ClassVisibility {
	readonly 'java-declarations': true;
}
