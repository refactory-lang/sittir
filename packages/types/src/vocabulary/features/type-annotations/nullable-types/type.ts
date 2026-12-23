import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Instantiation {
			export interface Nullable<G extends GrammarMap, K extends Under<'type.expression.instantiation.nullable'> = 'type.expression.instantiation.nullable'> extends SubKindOf<V.Type.Expression.Instantiation<G, K>, 'type' | 'typeArguments'> {
				// claimed by t
				readonly $path: K;
				readonly typeArguments?: never;
				readonly type: Slot<
					G,
					K,
					'type',
					| V.Identifier.Any<G>
					| V.Literal.Any<G>
					| V.Type.AnyWithExpression<G>
				>;
			}
		}
	}
}
