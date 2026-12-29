import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Element {
		export interface Dimension<G extends GrammarMap, K extends Under<'type.element.dimension'> = 'type.element.dimension'> extends SubKindOf<V.Type<G, K>> {
			readonly $path: K;
		}
	}
}
