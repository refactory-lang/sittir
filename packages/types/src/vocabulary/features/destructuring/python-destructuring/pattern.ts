import type { GrammarMap } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Pattern {
	export namespace Element {
		export namespace Spread {
			export interface Map<G extends GrammarMap, K extends Under<'pattern.element.spread.map'> = 'pattern.element.spread.map'> extends SubKindOf<V.Pattern.Element.Spread<G, K>> {
				// claimed by p
				readonly $path: K;
			}
		}
	}
	export namespace Expression {
		export namespace Collection {
			export namespace Tuple {
				export interface Bare<G extends GrammarMap, K extends Under<'pattern.expression.collection.tuple.bare'> = 'pattern.expression.collection.tuple.bare'> extends SubKindOf<V.Pattern.Expression.Collection.Tuple<G, K>> {
					// claimed by p
					readonly $path: K;
					readonly trailingComma?: Modifier;
				}
			}
		}
	}
}
