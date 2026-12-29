import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Element {
		export interface Dimension<G extends GrammarMap, K extends Under<'type.element.dimension'> = 'type.element.dimension'> {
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
