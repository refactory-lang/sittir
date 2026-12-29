import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Type {
	export namespace Element {
		export interface Tuple<G extends GrammarMap, K extends Under<'type.element.tuple'> = 'type.element.tuple'> extends SubKindOf<V.Type<G, K>> {
			readonly $path: K;
		}
		export namespace Tuple {
			export interface Member<G extends GrammarMap, K extends Under<'type.element.tuple.member'> = 'type.element.tuple.member'> extends SubKindOf<V.Type.Element.Tuple<G, K>> {
				readonly $path: K;
				readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | V.Pattern.Element.Spread<G>>;
				readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
			}
		}
	}
}
