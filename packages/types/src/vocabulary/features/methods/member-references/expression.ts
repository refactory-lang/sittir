import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export interface MemberReference<G extends GrammarMap, K extends Under<'expression.member_reference'> = 'expression.member_reference'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly object: Slot<G, K, 'object', V.Expression.Any<G> | V.Type.Any<G>>;
		readonly typeArguments?: Slot<G, K, 'typeArguments', V.Type.AnyWithTypeArgument<G>>[];
		readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
	}
}
