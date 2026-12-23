import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export interface MemberReference<G extends GrammarMap, K extends Under<'expression.member_reference'> = 'expression.member_reference'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly object: Slot<G, K, 'object', V.Expression.AnyWithType<G>>;
		readonly typeArguments?: Slot<G, K, 'typeArguments', V.Type.AnyWithTypeArgument<G>>[];
		readonly method: Slot<G, K, 'method', V.Identifier.Any<G>>;
	}
}
