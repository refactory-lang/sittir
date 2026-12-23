import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Import {
		export interface Specifier<G extends GrammarMap, K extends Under<'declaration.import.specifier'> = 'declaration.import.specifier'> {
			readonly export?: Slot<G, K, 'export', V.Identifier.Any<G> | V.Literal.String<G> | string>;
		}
	}
}
