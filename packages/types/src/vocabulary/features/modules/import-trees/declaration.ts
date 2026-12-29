import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Declaration {
	export namespace Import {
		export interface Specifier<G extends GrammarMap, K extends Under<'declaration.import.specifier'> = 'declaration.import.specifier'> {
			readonly path?: Slot<G, K, 'path', V.Identifier.Any<G>>;
		}
		export interface Package<G extends GrammarMap, K extends Under<'declaration.import.package'> = 'declaration.import.package'> extends SubKindOf<V.Declaration.Import<G, K>>, Fields.HasModule, Fields.Named {
			// claimed by r
			readonly $path: K;
			readonly module: Slot<G, K, 'module', V.Identifier.Any<G>>;
			readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
		}
	}
}
