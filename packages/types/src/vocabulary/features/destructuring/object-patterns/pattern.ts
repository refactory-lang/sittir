import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Pattern {
	export namespace Expression {
		export interface Assignment<G extends GrammarMap, K extends Under<'pattern.expression.assignment'> = 'pattern.expression.assignment'> extends SubKindOf<V.Pattern<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly default: Slot<G, K, 'default', V.Expression.Any<G>>;
			readonly name: Slot<G, K, 'name', V.Pattern.AnyWithExpression<G> | string>;
		}
		export namespace Collection {
			export interface Object<G extends GrammarMap, K extends Under<'pattern.expression.collection.object'> = 'pattern.expression.collection.object'> extends SubKindOf<V.Pattern<G, K>> {
				// claimed by t
				readonly $path: K;
				readonly properties?: Slot<G, K, 'properties', V.Pattern.Any<G> | string>[];
			}
		}
	}
}
