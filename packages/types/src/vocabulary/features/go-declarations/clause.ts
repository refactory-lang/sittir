import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as Fields from '../../read/fields.ts';
export namespace Clause {
	export namespace Import {
		export interface Wildcard<G extends GrammarMap, K extends Under<'clause.import.wildcard'> = 'clause.import.wildcard'> extends Fields.HasModule {
			readonly module?: Slot<G, K, 'module', V.Literal.String<G> | V.Literal.String.Raw<G>>;
		}
	}
}
