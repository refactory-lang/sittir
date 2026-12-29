import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export interface Function<G extends GrammarMap, K extends Under<'expression.function'> = 'expression.function'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
		readonly parameters?: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
		readonly statements: Slot<G, K, 'statements', V.Statement.Any<G>>[];
	}
}
