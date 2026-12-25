import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Modifier {
	export namespace Visibility {
		export namespace Public {
			export interface Restricted<G extends GrammarMap, K extends Under<'modifier.visibility.public.restricted'> = 'modifier.visibility.public.restricted'> extends SubKindOf<V.Modifier.Visibility.Public<G, K>> {
				// claimed by r
				readonly $path: K;
				readonly path: Slot<G, K, 'path', V.Identifier.Any<G>>;
			}
		}
	}
}
