import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Expression {
		export interface Reference<G extends GrammarMap, K extends Under<'pattern.expression.reference'> = 'pattern.expression.reference'> extends SubKindOf<V.Pattern<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly exclusive?: Modifier;
			readonly pattern: Slot<G, K, 'pattern', unknown>;
		}
	}
}
