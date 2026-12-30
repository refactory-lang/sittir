import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Literal {
	export namespace String {
		export namespace Interpolated {
			export interface Raw<G extends GrammarMap, K extends Under<'literal.string.interpolated.raw'> = 'literal.string.interpolated.raw'> extends SubKindOf<V.Literal.String.Interpolated<G, K>> {
				readonly $path: K;
			}
		}
	}
}
