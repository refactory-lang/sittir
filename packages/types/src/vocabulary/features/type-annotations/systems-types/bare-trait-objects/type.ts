import type { GrammarMap } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Type {
	export namespace Dynamic {
		export interface Bare<G extends GrammarMap, K extends Under<'type.dynamic.bare'> = 'type.dynamic.bare'> extends SubKindOf<V.Type.Dynamic<G, K>> {
			// claimed by r
			readonly $path: K;
		}
	}
}
