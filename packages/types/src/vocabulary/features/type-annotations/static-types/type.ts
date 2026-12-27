import type { GrammarMap, Slot, Text } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Collection {
			export interface List<G extends GrammarMap, K extends Under<'type.expression.collection.list'> = 'type.expression.collection.list'> extends SubKindOf<V.Type.Expression<G, K>> {
				// claimed by rt
				readonly $path: K;
				readonly element?: Slot<G, K, 'element', V.Identifier.Any<G> | V.Type.Any<G>>;
			}
		}
	}
	// claimed by rt
	export type Primitive<G extends GrammarMap> = Text<G, 'type.primitive'>;
}
