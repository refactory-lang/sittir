import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export interface Cast<G extends GrammarMap, K extends Under<'expression.cast'> = 'expression.cast'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly expression?: Slot<G, K, 'expression', V.Expression.Any<G>>;
		readonly type?: Slot<G, K, 'type', V.Type.Any<G>>;
	}
}
