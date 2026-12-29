import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as Fields from '../../read/fields.ts';
export namespace Declaration {
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> extends SubKindOf<V.Declaration<G, K>>, Fields.Named {
			// claimed by rt
			readonly $path: K;
			readonly name?: Slot<G, K, 'name', V.Expression.Any<G> | string>;
		}
	}
}
