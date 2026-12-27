import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Clause {
	export interface Catch<G extends GrammarMap, K extends Under<'clause.catch'> = 'clause.catch'> extends SubKindOf<V.Clause<G, K>> {
		// claimed by pt
		readonly $path: K;
		readonly group?: Modifier;
		// p only
		readonly name?: Slot<G, K, 'name', V.Pattern.AnyWithExpression<G>>;
		readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		readonly type?: Slot<G, K, 'type', unknown> | Slot<G, K, 'type', unknown>[];
	}
}
