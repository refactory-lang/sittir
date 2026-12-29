import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export interface Checked<G extends GrammarMap, K extends Under<'expression.checked'> = 'expression.checked'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
	}
	export interface Unchecked<G extends GrammarMap, K extends Under<'expression.unchecked'> = 'expression.unchecked'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
	}
}
