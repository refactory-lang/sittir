import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Collection {
		export interface List<G extends GrammarMap, K extends Under<'expression.collection.list'> = 'expression.collection.list'> {
			readonly lengths?: Slot<G, K, 'lengths', V.Expression.Any<G> | V.Type.Element.Dimension<G> | gate.In<G, features.Elisions, null>>[];
			readonly dimensions?: Slot<G, K, 'dimensions', V.Type.Element.Dimension<G>>[];
		}
	}
}
