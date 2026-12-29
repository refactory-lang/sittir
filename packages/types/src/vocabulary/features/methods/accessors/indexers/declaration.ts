import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface Index<G extends GrammarMap, K extends Under<'declaration.member.index'> = 'declaration.member.index'> extends SubKindOf<V.Declaration<G, K>> {
			readonly $path: K;
			readonly accessors?: Slot<G, K, 'accessors', V.Declaration.Member.Accessor.Any<G>>[];
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
	}
}
