import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Element {
		export interface Spread<G extends GrammarMap, K extends Under<'type.element.spread'> = 'type.element.spread'> extends SubKindOf<V.Type<G, K>> {
			// claimed by pt
			readonly $path: K;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
		}
	}
	export type Union<G extends GrammarMap> = V.Type.Expression.Binary.Logical.Or<G>;
	export namespace Expression {
		export namespace Binary {
			export namespace Logical {
				export interface Or<G extends GrammarMap, K extends Under<'type.expression.binary.logical.or'> = 'type.expression.binary.logical.or'> extends SubKindOf<V.Type.Expression<G, K>> {
					// claimed by pt
					readonly $path: K;
					readonly types: Slot<
						G,
						K,
						'types',
						| V.Identifier.Any<G>
						| V.Literal.Any<G>
						| V.Type.AnyWithExpression<G>
					>[];
				}
			}
		}
	}
}
