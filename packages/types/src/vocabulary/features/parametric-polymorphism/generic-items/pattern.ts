import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Pattern {
	export namespace Expression {
		export interface Instantiation<G extends GrammarMap, K extends Under<'pattern.expression.instantiation'> = 'pattern.expression.instantiation'> extends SubKindOf<V.Pattern<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G>>;
			readonly typeArguments: Slot<G, K, 'typeArguments', V.Element.TypeArgument<G>>[];
		}
	}
}
