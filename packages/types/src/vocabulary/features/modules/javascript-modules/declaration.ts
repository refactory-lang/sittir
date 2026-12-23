import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Import {
		export interface Alias<G extends GrammarMap, K extends Under<'declaration.import.alias'> = 'declaration.import.alias'> extends SubKindOf<V.Declaration.Import<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly module?: Slot<G, K, 'module', V.Literal.String<G>>;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly path?: Slot<G, K, 'path', V.Identifier.Any<G>>;
		}
		export interface Clause<G extends GrammarMap, K extends Under<'declaration.import.clause'> = 'declaration.import.clause'> extends SubKindOf<V.Declaration.Import<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly specifiers?: Slot<G, K, 'specifiers', V.Declaration.Import.Namespace<G> | V.Declaration.Import.Specifier<G>>[];
		}
	}
}
