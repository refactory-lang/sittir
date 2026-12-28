export type * from './declaration.ts';

import type { TypeAnnotations } from '../index.ts';
import type { NonNullAssertions } from '../non-null-assertions/index.ts';

/** Definite assignments: a declaration says that its variable has a value before its first use. */
export interface DefiniteAssignments extends TypeAnnotations, NonNullAssertions {
	readonly 'definite-assignments': true;
}
