import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Collection {
			export interface Map<G extends GrammarMap, K extends Under<'type.expression.collection.map'> = 'type.expression.collection.map'> extends SubKindOf<V.Type.Expression<G, K>> {
				readonly $path: K;
				readonly key: Slot<G, K, 'key', V.Type.Any<G>>;
				readonly value: Slot<G, K, 'value', V.Type.Any<G>>;
			}
		}
	}
}
