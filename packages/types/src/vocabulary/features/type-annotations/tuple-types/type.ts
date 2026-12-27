import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Collection {
			export interface Tuple<G extends GrammarMap, K extends Under<'type.expression.collection.tuple'> = 'type.expression.collection.tuple'> extends SubKindOf<V.Type.Expression<G, K>> {
				// claimed by rt
				readonly $path: K;
				readonly elements?: Slot<G, K, 'elements', V.Identifier.Any<G> | V.Type.Any<G>>[];
			}
		}
	}
}
