import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as Fields from '../../../../read/fields.ts';
export namespace Declaration {
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly abstract?: Modifier;
			// t only
		}
	}
	export namespace Member {
		export namespace Method {
			export namespace Signature {
				export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.method.signature.abstract'> = 'declaration.member.method.signature.abstract'> extends SubKindOf<V.Declaration.Member.Method.Signature<G, K>, 'name' | 'optional' | 'override' | 'parameters' | 'returnType' | 'typeParameters'>, Fields.Declaration.Named {
					// claimed by t
					readonly $path: K;
					readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
					readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
				}
			}
		}
	}
}
