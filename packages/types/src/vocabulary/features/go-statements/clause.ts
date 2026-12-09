import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Clause {
	export namespace Case {
		export interface Select<G extends GrammarMap, K extends Under<'clause.case.select'> = 'clause.case.select'> extends SubKindOf<V.Clause.Case<G, K>> {
			readonly $path: K;
			readonly communication?: Slot<G, K, 'communication', V.Statement.Any<G> | V.Expression.Any<G>>;
			readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		}
	}
}
