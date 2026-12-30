import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export namespace Class {
			export interface Record<G extends GrammarMap, K extends Under<'declaration.type.class.record'> = 'declaration.type.class.record'> extends SubKindOf<V.Declaration.Type.Class<G, K>, 'parameters'> {
				readonly $path: K;
				readonly parameters?: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
			}
		}
	}
}
