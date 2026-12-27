import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export interface Instantiation<G extends GrammarMap, K extends Under<'expression.instantiation'> = 'expression.instantiation'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by rt
		readonly $path: K;
		readonly function: Slot<G, K, 'function', V.Expression.AnyWithType<G>>;
		readonly typeArguments: Slot<G, K, 'typeArguments', V.Type.AnyWithTypeArgument<G>>[];
	}
}
