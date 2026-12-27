import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Collection {
			export interface Object<G extends GrammarMap, K extends Under<'type.expression.collection.object'> = 'type.expression.collection.object'> extends SubKindOf<V.Type.Expression<G, K>> {
				// claimed by t
				readonly $path: K;
				readonly members?: Slot<G, K, 'members', V.Declaration.Any<G>>[];
			}
		}
	}
}
