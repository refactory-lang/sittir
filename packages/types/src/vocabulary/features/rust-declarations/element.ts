import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Element {
	export interface Attributed<G extends GrammarMap, K extends Under<'element.attributed'> = 'element.attributed'> extends SubKindOf<V.Element<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly attributes: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		readonly value: Slot<G, K, 'value', V.Expression.Any<G>>;
	}
	export namespace Struct {
		export interface Field<G extends GrammarMap, K extends Under<'element.struct.field'> = 'element.struct.field'> {
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		}
	}
	export namespace Predicate {
		export interface Lifetime<G extends GrammarMap, K extends Under<'element.predicate.lifetime'> = 'element.predicate.lifetime'> extends SubKindOf<V.Element.Predicate<G, K>, 'bounded'> {
			readonly $path: K;
			readonly bounded: Slot<G, K, 'bounded', V.Identifier.Lifetime<G>>;
		}
	}
	export interface TypeArgument<G extends GrammarMap, K extends Under<'element.type_argument'> = 'element.type_argument'> {
		readonly bounds?: Slot<G, K, 'bounds', V.Type.AnyWithBounds<G>>[];
	}
}
