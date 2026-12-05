import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Defer<G extends GrammarMap, K extends Under<'statement.defer'> = 'statement.defer'> extends SubKindOf<V.Statement<G, K>> {
		readonly $path: K;
		readonly call: Slot<G, K, 'call', V.Expression.Any<G>>;
	}
}
