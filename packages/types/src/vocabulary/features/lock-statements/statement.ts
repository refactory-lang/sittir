import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Lock<G extends GrammarMap, K extends Under<'statement.lock'> = 'statement.lock'> extends SubKindOf<V.Statement<G, K>> {
		readonly $path: K;
		readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		readonly value: Slot<G, K, 'value', V.Expression.Any<G>>;
	}
}
