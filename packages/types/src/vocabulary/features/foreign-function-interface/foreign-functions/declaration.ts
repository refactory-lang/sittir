import type { GrammarMap, Slot } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap> {
		readonly extern?: Modifier<V.Extern<G>>;
	}
	export namespace Module {
		export interface Foreign<G extends GrammarMap, K extends Under<'declaration.module.foreign'> = 'declaration.module.foreign'> extends SubKindOf<V.Declaration.Module<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly abi?: Slot<G, K, 'abi', V.Literal.String<G> | V.Literal.String.Bytes<G> | V.Literal.String.C<G>>;
		}
	}
}
