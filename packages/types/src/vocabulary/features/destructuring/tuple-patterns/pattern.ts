import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Pattern {
	export interface Parenthesized<G extends GrammarMap, K extends Under<'pattern.parenthesized'> = 'pattern.parenthesized'> extends SubKindOf<V.Pattern<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly pattern: Slot<G, K, 'pattern', V.Pattern.AnyWithExpression<G>>;
	}
	export interface Tuple<G extends GrammarMap, K extends Under<'pattern.tuple'> = 'pattern.tuple'> extends SubKindOf<V.Pattern<G, K>> {
		// claimed by pr
		readonly $path: K;
		readonly elements?: Slot<G, K, 'elements', V.Pattern.AnyWithExpression<G>>[];
	}
}
