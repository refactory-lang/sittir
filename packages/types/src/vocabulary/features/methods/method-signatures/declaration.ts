import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Method {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.method.signature'> = 'declaration.member.method.signature'> extends SubKindOf<V.Declaration.Member.Method<G, K>, 'async' | 'bounds' | 'name' | 'optional' | 'override' | 'parameters' | 'readonly' | 'receiver' | 'returnType' | 'typeParameters'> {
				// claimed by rt
				readonly $path: K;
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
				readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.AnyWithType<G> | string>[];
				// t only
			}
			export namespace Signature {
				export interface Static<G extends GrammarMap, K extends Under<'declaration.member.method.signature.static'> = 'declaration.member.method.signature.static'> extends SubKindOf<V.Declaration.Member.Method.Signature<G, K>> {
					// claimed by rt
					readonly $path: K;
				}
			}
		}
	}
}
