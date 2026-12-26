import type { GrammarMap, Slot, Text } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly extern?: Slot<G, K, 'extern', V.Modifier.Extern<G> | Text<G, 'modifier.extern'>>;
		// r only
	}
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly extern?: Slot<G, K, 'extern', V.Modifier.Extern<G> | Text<G, 'modifier.extern'>>;
			// rt only
		}
	}
	export namespace Module {
		export interface Foreign<G extends GrammarMap, K extends Under<'declaration.module.foreign'> = 'declaration.module.foreign'> extends SubKindOf<V.Declaration.Module<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly extern: Slot<G, K, 'extern', V.Modifier.Extern<G> | Text<G, 'modifier.extern'>>;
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
