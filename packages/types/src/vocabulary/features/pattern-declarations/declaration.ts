import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Variable {
		export interface Pattern<G extends GrammarMap, K extends Under<'declaration.variable.pattern'> = 'declaration.variable.pattern'> extends SubKindOf<V.Declaration.Variable<G, K>, 'name' | 'type' | 'value'> {
			// claimed by t
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Pattern.Any<G>>;
			readonly value?: Slot<G, K, 'value', V.Expression.Any<G>>;
		}
	}
}
