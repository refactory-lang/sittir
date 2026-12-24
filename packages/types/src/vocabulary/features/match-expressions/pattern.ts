import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export type Or<G extends GrammarMap> = V.Pattern.Expression.Binary.Logical.Or<G>;
	export namespace Declaration {
		export interface Variable<G extends GrammarMap, K extends Under<'pattern.declaration.variable'> = 'pattern.declaration.variable'> extends SubKindOf<V.Pattern<G, K>> {
			// claimed by pr
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
		}
	}
	export namespace Expression {
		export namespace Binary {
			export namespace Logical {
				export interface Or<G extends GrammarMap, K extends Under<'pattern.expression.binary.logical.or'> = 'pattern.expression.binary.logical.or'> extends SubKindOf<V.Pattern<G, K>> {
					// claimed by pr
					readonly $path: K;
					readonly patterns: Slot<G, K, 'patterns', V.Pattern.Any<G>>[];
				}
			}
		}
	}
}
