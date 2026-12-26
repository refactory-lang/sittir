import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as gate from '../../../../utils.ts';
import type * as features from '../../../index.ts';
export namespace Expression {
	export namespace Collection {
		export interface Struct<G extends GrammarMap, K extends Under<'expression.collection.struct'> = 'expression.collection.struct'> extends SubKindOf<V.Expression<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly fields: Slot<G, K, 'fields', V.Element.Struct.Base<G> | V.Element.Struct.Field<G> | gate.In<G, features.GoExpressions, V.Element.Pair<G> | V.Expression.Any<G>>>[];
			readonly type: Slot<
				G,
				K,
				'type',
				| V.Identifier<G>
				| V.Type.Any<G>
				| V.Identifier.Any<G>
			>;
		}
	}
}
