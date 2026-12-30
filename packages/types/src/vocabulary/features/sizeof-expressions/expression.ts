import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Unary {
		export interface Sizeof<G extends GrammarMap, K extends Under<'expression.unary.sizeof'> = 'expression.unary.sizeof'> extends SubKindOf<V.Expression.Unary<G, K>, 'argument'> {
			readonly $path: K;
			readonly argument: Slot<G, K, 'argument', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
		}
	}
}
