import type { GrammarMap, Slot } from '../../map.ts';
import type { Flag, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export interface Interpolation<G extends GrammarMap, K extends Under<'expression.interpolation'> = 'expression.interpolation'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by pt
		readonly $path: K;
		readonly conversion?: Slot<G, K, 'conversion', V.Expression.Interpolation.Conversion<G>>;
		// p only
		readonly debug?: Flag;
		// p only
		readonly expression?: Slot<G, K, 'expression', V.Expression.Any<G> | V.Pattern.Expression.Collection.Tuple.Bare<G>>;
		readonly formatSpec?: Slot<G, K, 'formatSpec', V.Expression.Interpolation.Format<G>>;
		// p only
	}
}
