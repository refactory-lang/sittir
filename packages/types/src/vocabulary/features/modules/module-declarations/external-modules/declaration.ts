import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as Fields from '../../../../read/fields.ts';
export namespace Declaration {
	export namespace Module {
		export interface External<G extends GrammarMap, K extends Under<'declaration.module.external'> = 'declaration.module.external'> extends SubKindOf<V.Declaration.Module<G, K>, 'name'>, Fields.Declaration.Named {
			// claimed by t
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.String<G>>;
		}
	}
}
