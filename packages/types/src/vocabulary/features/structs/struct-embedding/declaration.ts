import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Field {
			export interface Embedded<G extends GrammarMap, K extends Under<'declaration.member.field.embedded'> = 'declaration.member.field.embedded'> extends SubKindOf<V.Declaration.Member.Field<G, K>, 'names'> {
				// claimed by g
				readonly $path: K;
				readonly accessLevel?: never;
				readonly names?: never;
			}
		}
	}
}
