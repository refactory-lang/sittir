import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Element {
		export interface Dimension<G extends GrammarMap, K extends Under<'type.element.dimension'> = 'type.element.dimension'> extends SubKindOf<V.Type<G, K>> {
			readonly $path: K;
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		}
	}
	export namespace Expression {
		export namespace Collection {
			export interface List<G extends GrammarMap, K extends Under<'type.expression.collection.list'> = 'type.expression.collection.list'> {
				readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			}
		}
	}
}
