import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export namespace Alias {
			export interface Associated<G extends GrammarMap, K extends Under<'declaration.type.alias.associated'> = 'declaration.type.alias.associated'> extends SubKindOf<V.Declaration.Type.Alias<G, K>, 'bounds' | 'name' | 'typeParameters'> {
				// claimed by r
				readonly $path: K;
				readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G> | V.Type.AnyWithBounds<G>>[];
				readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			}
		}
	}
	export namespace Member {
		export type Alias<G extends GrammarMap> = V.Declaration.Type.Alias.Any<G>;
	}
}
