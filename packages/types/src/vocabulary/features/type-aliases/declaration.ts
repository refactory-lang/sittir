import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Alias<G extends GrammarMap, K extends Under<'declaration.type.alias'> = 'declaration.type.alias'> extends SubKindOf<V.Declaration<G, K>> {
			// claimed by prt
			readonly $path: K;
			readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly value?: Slot<
				G,
				K,
				'value',
				| V.Identifier.Any<G>
				| V.Literal.Any<G>
				| V.Type.AnyWithExpression<G>
			>;
		}
	}
}
