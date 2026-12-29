import type { GrammarMap, Text } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Clause {
	export namespace Bounds {
		export type Constructor<G extends GrammarMap> = Text<G, 'clause.bounds.constructor'>;
		export type NonNull<G extends GrammarMap> = Text<G, 'clause.bounds.non_null'>;
		export interface ReferenceType<G extends GrammarMap, K extends Under<'clause.bounds.reference_type'> = 'clause.bounds.reference_type'> extends SubKindOf<V.Clause<G, K>> {
			readonly $path: K;
			readonly nullable?: Modifier;
		}
		export type Unmanaged<G extends GrammarMap> = Text<G, 'clause.bounds.unmanaged'>;
		export type ValueType<G extends GrammarMap> = Text<G, 'clause.bounds.value_type'>;
	}
}
