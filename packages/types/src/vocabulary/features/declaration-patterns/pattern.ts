import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Declaration {
		export interface Variable<G extends GrammarMap, K extends Under<'pattern.declaration.variable'> = 'pattern.declaration.variable'> extends SubKindOf<V.Pattern<G, K>> {
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly type: Slot<G, K, 'type', V.Type.Any<G>>;
		}
	}
}
