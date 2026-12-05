import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Element {
		export interface Attributed<G extends GrammarMap, K extends Under<'type.element.attributed'> = 'type.element.attributed'> extends SubKindOf<V.Type<G, K>> {
			readonly $path: K;
			readonly attributes: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			readonly type: Slot<G, K, 'type', V.Type.Any<G>>;
		}
	}
}
