import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Import {
		export interface Specifier<G extends GrammarMap, K extends Under<'declaration.import.specifier'> = 'declaration.import.specifier'> extends SubKindOf<V.Declaration.Import<G, K>> {
			// claimed by prt
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.String<G> | string>;
			readonly export?: Slot<G, K, 'export', V.Identifier.Any<G> | V.Literal.String<G> | string>;
			// pt only
			readonly path?: Slot<G, K, 'path', V.Identifier.Any<G>>;
			// r only
		}
	}
}
