import type { GrammarMap, Slot } from '../../map.ts';
import type { Flag, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export interface Interpolation<G extends GrammarMap, K extends Under<'expression.interpolation'> = 'expression.interpolation'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by pt
		readonly $path: K;
		readonly expression?: Slot<G, K, 'expression', V.Expression.Any<G> | V.Pattern.Expression.Collection.Tuple.Bare<G>>;
	}
}
