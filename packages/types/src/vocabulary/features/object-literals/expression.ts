import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Expression {
	export namespace Collection {
		export interface Object<G extends GrammarMap, K extends Under<'expression.collection.object'> = 'expression.collection.object'> extends SubKindOf<V.Expression<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly properties?: Slot<
				G,
				K,
				'properties',
				| V.Declaration.Member.Accessor.Any<G>
				| V.Declaration.Member.Method.Any<G>
				| V.Element.Any<G>
				| V.Identifier.Any<G>
				| gate.In<G, features.CsharpExpressions, V.Expression.Any<G>>
				| string
			>[];
		}
	}
}
