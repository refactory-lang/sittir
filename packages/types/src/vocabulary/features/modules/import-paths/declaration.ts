import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Import {
		export interface Wildcard<G extends GrammarMap, K extends Under<'declaration.import.wildcard'> = 'declaration.import.wildcard'> {
			readonly path?: Slot<G, K, 'path', V.Identifier.Any<G>>;
		}
	}
}
