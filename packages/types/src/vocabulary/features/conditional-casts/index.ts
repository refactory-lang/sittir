export type * from './expression.ts';

import type { StaticTypes } from '../type-annotations/static-types/index.ts';

/** Conditional casts: a cast that gives nothing where the value is of another type. */
export interface ConditionalCasts extends StaticTypes {
	readonly 'conditional-casts': true;
}
