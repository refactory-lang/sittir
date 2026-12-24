import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Clause {
	export namespace Import {
		export interface Relative<G extends GrammarMap, K extends Under<'clause.import.relative'> = 'clause.import.relative'> extends SubKindOf<V.Clause.Import<G, K>> {
			// claimed by p
			readonly $path: K;
			readonly level?: number;
			readonly module?: Slot<G, K, 'module', V.Identifier.Qualified<G>>;
		}
	}
}
