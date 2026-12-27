import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Collection {
			export namespace List {
				export interface Sized<G extends GrammarMap, K extends Under<'type.expression.collection.list.sized'> = 'type.expression.collection.list.sized'> extends SubKindOf<V.Type.Expression.Collection.List<G, K>> {
					// claimed by r
					readonly $path: K;
					readonly length?: Slot<G, K, 'length', V.Expression.Any<G>>;
				}
			}
		}
	}
}
