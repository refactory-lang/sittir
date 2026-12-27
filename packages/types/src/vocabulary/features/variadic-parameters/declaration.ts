import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Parameter {
		export interface Variadic<G extends GrammarMap, K extends Under<'declaration.parameter.variadic'> = 'declaration.parameter.variadic'> extends SubKindOf<V.Declaration.Parameter<G, K>, 'mutable'> {
			// claimed by r
			readonly $path: K;
			readonly pattern?: Slot<G, K, 'pattern', unknown>;
		}
	}
}
