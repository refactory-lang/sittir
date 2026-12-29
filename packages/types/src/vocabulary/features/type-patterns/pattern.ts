import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export interface Instanceof<G extends GrammarMap, K extends Under<'pattern.instanceof'> = 'pattern.instanceof'> extends SubKindOf<V.Pattern<G, K>> {
		readonly $path: K;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
	}
}
