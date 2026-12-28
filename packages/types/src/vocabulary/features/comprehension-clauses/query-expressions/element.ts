import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Element {
	export interface Ordering<G extends GrammarMap, K extends Under<'element.ordering'> = 'element.ordering'> extends SubKindOf<V.Element<G, K>> {
		readonly $path: K;
		readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
	}
	export namespace Ordering {
		export interface Ascending<G extends GrammarMap, K extends Under<'element.ordering.ascending'> = 'element.ordering.ascending'> extends SubKindOf<V.Element.Ordering<G, K>> {
			readonly $path: K;
		}
		export interface Descending<G extends GrammarMap, K extends Under<'element.ordering.descending'> = 'element.ordering.descending'> extends SubKindOf<V.Element.Ordering<G, K>> {
			readonly $path: K;
		}
	}
}
