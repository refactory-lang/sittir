import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Literal {
	export interface Default<G extends GrammarMap, K extends Under<'literal.default'> = 'literal.default'> extends SubKindOf<V.Literal<G, K>> {
		readonly $path: K;
		readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
	}
}
