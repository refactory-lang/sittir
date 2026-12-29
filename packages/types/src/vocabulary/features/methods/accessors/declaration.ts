import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> extends SubKindOf<V.Declaration<G, K>>, Fields.Declaration.Named {
				// claimed by pt
				readonly $path: K;
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
				readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
			}
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> extends SubKindOf<V.Declaration<G, K>>, Fields.Declaration.Named {
				// claimed by pt
				readonly $path: K;
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
				readonly parameter: Slot<G, K, 'parameter', V.Declaration.Parameter.AnyWithPattern<G> | string>;
				readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
			}
		}
	}
}
