import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Element {
		export interface Dimension<G extends GrammarMap, K extends Under<'type.element.dimension'> = 'type.element.dimension'> {
			readonly length?: Slot<G, K, 'length', V.Expression.Any<G>>;
		}
	}
}
