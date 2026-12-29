import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as Fields from '../../../../read/fields.ts';
export namespace Declaration {
	export namespace Member {
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> extends SubKindOf<V.Declaration<G, K>>, Fields.Declaration.Named {
			// claimed by t
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
			readonly value?: Slot<G, K, 'value', V.Expression.Any<G>>;
		}
	}
}
