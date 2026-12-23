import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Statement {
		export namespace Block {
			export interface Const<G extends GrammarMap, K extends Under<'pattern.statement.block.const'> = 'pattern.statement.block.const'> extends SubKindOf<V.Pattern<G, K>> {
				// claimed by r
				readonly $path: K;
				readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
				readonly trailingExpression?: Slot<G, K, 'trailingExpression', V.Expression.Any<G>>;
			}
		}
	}
}
