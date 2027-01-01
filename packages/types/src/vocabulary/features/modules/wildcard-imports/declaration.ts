import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Import {
		export interface Wildcard<G extends GrammarMap, K extends Under<'declaration.import.wildcard'> = 'declaration.import.wildcard'> extends SubKindOf<V.Declaration.Import<G, K>> {
			// claimed by pr
			readonly $path: K;
		}
	}
}
