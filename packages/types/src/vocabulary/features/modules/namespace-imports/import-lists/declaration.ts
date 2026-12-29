import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as Fields from '../../../../read/fields.ts';
export namespace Declaration {
	export namespace Import {
		export interface Namespace<G extends GrammarMap, K extends Under<'declaration.import.namespace'> = 'declaration.import.namespace'> extends Fields.HasModule {
			readonly module?: Slot<G, K, 'module', V.Identifier.Any<G> | V.Literal.String<G> | V.Literal.String.Raw<G> | string>;
		}
	}
}
