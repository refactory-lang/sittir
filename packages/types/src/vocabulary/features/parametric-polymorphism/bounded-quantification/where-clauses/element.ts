import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Element {
	export interface Predicate<G extends GrammarMap, K extends Under<'element.predicate'> = 'element.predicate'> extends SubKindOf<V.Element<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly bounds: Slot<G, K, 'bounds', V.Type.AnyWithBounds<G>>[];
		readonly bounded: Slot<G, K, 'bounded', V.Type.AnyWithBounds<G> | V.Identifier.Lifetime<G>>;
		readonly typeParameters?: Slot<
			G,
			K,
			'typeParameters',
			V.Declaration.TypeParameter<G> | V.Declaration.TypeParameter.Lifetime<G> | V.Declaration.TypeParameter.Value<G>
		>[];
	}
	export namespace Predicate {
		export interface Lifetime<G extends GrammarMap, K extends Under<'element.predicate.lifetime'> = 'element.predicate.lifetime'> extends SubKindOf<V.Element.Predicate<G, K>, 'bounded'> {
			// claimed by r
			readonly $path: K;
			readonly bounded: Slot<G, K, 'bounded', V.Identifier.Lifetime<G>>;
		}
	}
	export interface TypeArgument<G extends GrammarMap, K extends Under<'element.type_argument'> = 'element.type_argument'> {
		readonly bounds?: Slot<G, K, 'bounds', V.Type.AnyWithBounds<G>>[];
	}
}
