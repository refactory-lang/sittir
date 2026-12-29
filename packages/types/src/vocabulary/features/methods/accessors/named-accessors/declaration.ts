import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as Fields from '../../../../read/fields.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> extends Fields.Declaration.Named {
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
			}
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> extends Fields.Declaration.Named {
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
				readonly parameter: Slot<G, K, 'parameter', V.Declaration.Parameter.AnyWithPattern<G> | string>;
			}
		}
	}
}
