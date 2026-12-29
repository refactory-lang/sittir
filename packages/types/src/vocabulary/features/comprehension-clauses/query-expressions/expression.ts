import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export namespace Comprehension {
		export interface Query<G extends GrammarMap, K extends Under<'expression.comprehension.query'> = 'expression.comprehension.query'> extends SubKindOf<V.Expression<G, K>> {
			readonly $path: K;
			readonly body: Slot<G, K, 'body', V.Expression.Any<G> | V.Clause.Comprehension.Group<G>>;
			readonly clauses: Slot<G, K, 'clauses', V.Clause.Comprehension.Any<G>>[];
			readonly continuations?: Slot<G, K, 'continuations', V.Clause.Comprehension.Into<G>>[];
		}
	}
}
