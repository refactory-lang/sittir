import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export interface Wildcard<G extends GrammarMap, K extends Under<'type.wildcard'> = 'type.wildcard'> extends SubKindOf<V.Type<G, K>> {
		readonly $path: K;
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		readonly lowerBound?: Slot<G, K, 'lowerBound', V.Type.Any<G>>;
		readonly upperBound?: Slot<G, K, 'upperBound', V.Type.Any<G>>;
	}
}
