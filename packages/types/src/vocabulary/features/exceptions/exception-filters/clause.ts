import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Clause {
	export interface Catch<G extends GrammarMap, K extends Under<'clause.catch'> = 'clause.catch'> {
		readonly guard?: Slot<G, K, 'guard', V.Expression.Any<G>>;
	}
}
