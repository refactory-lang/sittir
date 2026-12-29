export type * from './expression.ts';

import type { NewExpressions } from '../index.ts';

/** Inferred construction: a construction that leaves its type to the place it stands in. */
export interface InferredConstruction extends NewExpressions {
	readonly 'inferred-construction': true;
}
