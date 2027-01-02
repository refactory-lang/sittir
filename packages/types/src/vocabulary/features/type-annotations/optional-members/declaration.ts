import type { GrammarMap } from '../../../map.ts';
import type { Modifier, ModifierOf, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Field {
			export interface Optional<G extends GrammarMap, K extends Under<'declaration.member.field.optional'> = 'declaration.member.field.optional'> extends SubKindOf<V.Declaration.Member.Field<G, K>>, ModifierOf<'presence'> {
				// claimed by t
				readonly $path: K;
			}
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.field.signature'> = 'declaration.member.field.signature'> {
				readonly optional?: Modifier;
			}
		}
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly optional?: Modifier;
			// t only
		}
		export namespace Method {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.method.signature'> = 'declaration.member.method.signature'> {
				readonly optional?: Modifier;
				// t only
			}
			export namespace Signature {
				export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.method.signature.abstract'> = 'declaration.member.method.signature.abstract'> {
					readonly optional?: Modifier;
				}
			}
		}
	}
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly optional?: Modifier;
		// t only
	}
}
