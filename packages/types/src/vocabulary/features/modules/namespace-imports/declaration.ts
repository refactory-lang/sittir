import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Import {
		export interface Namespace<G extends GrammarMap, K extends Under<'declaration.import.namespace'> = 'declaration.import.namespace'> extends SubKindOf<V.Declaration.Import<G, K>> {
			// claimed by pt
			readonly $path: K;
			readonly module?: Slot<G, K, 'module', V.Identifier.Any<G> | V.Literal.String<G> | V.Literal.String.Raw<G> | string>;
			// p only
			readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | string>;
		}
	}
}
