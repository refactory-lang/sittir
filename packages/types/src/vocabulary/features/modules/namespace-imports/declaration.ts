import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Declaration {
	export namespace Import {
		export interface Namespace<G extends GrammarMap, K extends Under<'declaration.import.namespace'> = 'declaration.import.namespace'> extends SubKindOf<V.Declaration.Import<G, K>>, Fields.Named {
			// claimed by pt
			readonly $path: K;
			readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | string>;
		}
	}
}
