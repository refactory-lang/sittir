import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Import {
		export interface List<G extends GrammarMap, K extends Under<'declaration.import.list'> = 'declaration.import.list'> extends SubKindOf<V.Declaration.Import<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly items?: Slot<
				G,
				K,
				'items',
				| V.Identifier.Any<G>
				| V.Declaration.Import.Specifier<G>
				| V.Declaration.Import.List.Any<G>
				| V.Declaration.Import.Wildcard<G>
			>[];
		}
		export namespace List {
			export interface Scoped<G extends GrammarMap, K extends Under<'declaration.import.list.scoped'> = 'declaration.import.list.scoped'> extends SubKindOf<V.Declaration.Import.List<G, K>> {
				// claimed by r
				readonly $path: K;
				readonly list: Slot<G, K, 'list', V.Declaration.Import.List<G>>;
				readonly path?: Slot<G, K, 'path', V.Identifier.Any<G>>;
			}
		}
	}
}
