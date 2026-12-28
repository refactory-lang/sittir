import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Attribute {
	export interface List<G extends GrammarMap, K extends Under<'attribute.list'> = 'attribute.list'> extends SubKindOf<V.Attribute<G, K>> {
		readonly $path: K;
		readonly attributes: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		readonly target: Slot<G, K, 'target', string>;
	}
}
