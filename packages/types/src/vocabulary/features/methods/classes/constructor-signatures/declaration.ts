import type { GrammarMap } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Constructor {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.constructor.signature'> = 'declaration.member.constructor.signature'> extends SubKindOf<V.Declaration.Member.Constructor<G, K>> {
				// claimed by t
				readonly $path: K;
			}
		}
	}
}
