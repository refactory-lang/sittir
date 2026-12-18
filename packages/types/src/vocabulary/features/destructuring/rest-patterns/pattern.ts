import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Pattern {
	export namespace Element {
		export interface Spread<G extends GrammarMap, K extends Under<'pattern.element.spread'> = 'pattern.element.spread'> extends SubKindOf<V.Pattern<G, K>> {
			// claimed by pt
			readonly $path: K;
			readonly pattern: Slot<G, K, 'pattern', V.Pattern.AnyWithExpression<G> | string>;
		}
	}
}
