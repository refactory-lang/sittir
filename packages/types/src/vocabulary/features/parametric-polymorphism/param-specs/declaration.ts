import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Declaration {
	export namespace TypeParameter {
		export interface Parameters<G extends GrammarMap, K extends Under<'declaration.type_parameter.parameters'> = 'declaration.type_parameter.parameters'> extends SubKindOf<V.Declaration.TypeParameter<G, K>, 'bounds' | 'const' | 'name'>, Fields.Declaration.Named {
			// claimed by p
			readonly $path: K;
			readonly const?: never;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
		}
	}
}
