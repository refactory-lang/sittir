import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Cast {
		export interface Conditional<G extends GrammarMap, K extends Under<'expression.cast.conditional'> = 'expression.cast.conditional'> extends SubKindOf<V.Expression.Cast<G, K>, 'expression' | 'type'> {
			readonly $path: K;
			readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
		}
	}
}
