export type * from './type.ts';

import type { TupleTypes } from '../index.ts';

/** Named tuple members: a tuple type names its members. */
export interface NamedTupleMembers extends TupleTypes {
	readonly 'named-tuple-members': true;
}
