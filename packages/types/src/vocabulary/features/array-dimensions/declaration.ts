import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly dimensions?: Slot<G, K, 'dimensions', V.Type.Element.Dimension<G>>[];
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly dimensions?: Slot<G, K, 'dimensions', V.Type.Element.Dimension<G>>[];
	}
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly dimensions?: Slot<G, K, 'dimensions', V.Type.Element.Dimension<G>>[];
		}
	}
}
