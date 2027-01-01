export type * from './clause.ts';
export type * from './statement.ts';

import type { LabeledControlFlow } from '../labeled-control-flow/index.ts';
import type { ValuedBreaks } from '../valued-breaks/index.ts';

/** Java's statements: a try-with-resources with handlers and a finalizer, a switch's arrow case, which runs its body alone, and `yield`, which gives a `switch` expression its value. */
export interface JavaStatements extends LabeledControlFlow, ValuedBreaks {
	readonly 'java-statements': true;
}
