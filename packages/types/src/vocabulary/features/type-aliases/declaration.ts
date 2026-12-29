import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as Fields from '../../read/fields.ts';
export namespace Declaration {
	export namespace Type {
		export interface TypeAlias<G extends GrammarMap, K extends Under<'declaration.type.type_alias'> = 'declaration.type.type_alias'> extends SubKindOf<V.Declaration<G, K>>, Fields.Named {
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
