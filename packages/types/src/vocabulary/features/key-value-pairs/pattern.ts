import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Object {
		export interface Pair<G extends GrammarMap, K extends Under<'pattern.object.pair'> = 'pattern.object.pair'> extends SubKindOf<V.Pattern.Object<G, K>> {
			// claimed by pt
			readonly $path: K;
			readonly key: Slot<G, K, 'key', V.Pattern.AnyWithExpression<G> | string>;
			readonly value?: Slot<G, K, 'value', V.Pattern.AnyWithExpression<G>>;
		}
	}
}
