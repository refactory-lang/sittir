import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap> {
		readonly extern?: Modifier<V.Extern<G>>;
	}
	export namespace Member {
		export interface Method<G extends GrammarMap> {
			readonly extern?: Modifier<V.Extern<G>>;
		}
		export namespace Method {
			export interface Class<G extends GrammarMap> {
				readonly extern?: never;
			}
			export namespace Signature {
				export interface Abstract<G extends GrammarMap> {
					readonly extern?: never;
				}
			}
			export interface Special<G extends GrammarMap> {
				readonly extern?: never;
			}
		}
	}
	export namespace Module {
		export interface Foreign<G extends GrammarMap, K extends Under<'declaration.module.foreign'> = 'declaration.module.foreign'> extends SubKindOf<V.Declaration.Module<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly abi?: Slot<G, K, 'abi', V.Literal.String<G> | V.Literal.String.Bytes<G> | V.Literal.String.C<G>>;
		}
	}
	export namespace Parameter {
		export interface Variadic<G extends GrammarMap, K extends Under<'declaration.parameter.variadic'> = 'declaration.parameter.variadic'> extends SubKindOf<V.Declaration.Parameter<G, K>, 'mutable'> {
			// claimed by r
			readonly $path: K;
			readonly pattern?: Slot<G, K, 'pattern', unknown>;
		}
	}
}
