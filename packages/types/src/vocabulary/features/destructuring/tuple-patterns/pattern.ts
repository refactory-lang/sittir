import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Pattern {
	export namespace Expression {
		export namespace Collection {
			export interface Tuple<G extends GrammarMap, K extends Under<'pattern.expression.collection.tuple'> = 'pattern.expression.collection.tuple'> extends SubKindOf<V.Pattern<G, K>> {
				// claimed by pr
				readonly $path: K;
				readonly elements?: Slot<G, K, 'elements', V.Pattern.AnyWithExpression<G>>[];
			}
		}
		export interface Parenthesized<G extends GrammarMap, K extends Under<'pattern.expression.parenthesized'> = 'pattern.expression.parenthesized'> extends SubKindOf<V.Pattern<G, K>> {
			// claimed by pr
			readonly $path: K;
			readonly pattern: Slot<G, K, 'pattern', V.Pattern.AnyWithExpression<G>>;
		}
	}
}
