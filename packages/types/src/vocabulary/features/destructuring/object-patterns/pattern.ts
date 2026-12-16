import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Pattern {
	export interface Assignment<G extends GrammarMap, K extends Under<'pattern.assignment'> = 'pattern.assignment'> extends SubKindOf<V.Pattern<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly default: Slot<G, K, 'default', V.Expression.Any<G>>;
		readonly name: Slot<G, K, 'name', V.Pattern.AnyWithExpression<G>>;
	}
	export interface Object<G extends GrammarMap, K extends Under<'pattern.object'> = 'pattern.object'> extends SubKindOf<V.Pattern<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly properties?: Slot<G, K, 'properties', V.Pattern.Any<G> | string>[];
	}
	export namespace Object {
		export interface Assignment<G extends GrammarMap, K extends Under<'pattern.object.assignment'> = 'pattern.object.assignment'> extends SubKindOf<V.Pattern.Object<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly default: Slot<G, K, 'default', V.Expression.Any<G>>;
			readonly name: Slot<G, K, 'name', V.Pattern.Any<G> | string>;
		}
	}
}
