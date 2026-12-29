import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Method {
			export namespace Signature {
				export interface Static<G extends GrammarMap, K extends Under<'declaration.member.method.signature.static'> = 'declaration.member.method.signature.static'> extends SubKindOf<V.Declaration.Member.Method.Signature<G, K>> {
					// claimed by rt
					readonly $path: K;
				}
			}
			export interface Static<G extends GrammarMap, K extends Under<'declaration.member.method.static'> = 'declaration.member.method.static'> extends SubKindOf<V.Declaration.Member.Method<G, K>, 'name'>, Fields.Declaration.Named {
				// claimed by prt
				readonly $path: K;
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
			}
		}
	}
}
