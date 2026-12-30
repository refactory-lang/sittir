import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Pattern {
	export namespace Expression {
		export namespace Call {
			export interface Construct<G extends GrammarMap, K extends Under<'pattern.expression.call.construct'> = 'pattern.expression.call.construct'> extends SubKindOf<V.Pattern<G, K>> {
				readonly $path: K;
				readonly arguments?: Slot<G, K, 'arguments', V.Pattern.Any<G>>[];
				readonly fields?: Slot<G, K, 'fields', V.Pattern.Any<G>>[];
				readonly type?: Slot<
					G,
					K,
					'type',
					| V.Identifier.Simple<G>
					| V.Identifier.Qualified<G>
					| V.Identifier.Any<G>
					| V.Type.Expression.Instantiation.Turbofish<G>
					| gate.In<G, features.JavaPatterns, V.Type.Expression.Instantiation<G>>
					| gate.In<G, features.CsharpPatterns, V.Type.Any<G>>
					| string
				>;
			}
		}
	}
}
