import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export interface Sequence<G extends GrammarMap, K extends Under<'expression.sequence'> = 'expression.sequence'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly expressions: Slot<G, K, 'expressions', V.Expression.Any<G>>[];
	}
}
