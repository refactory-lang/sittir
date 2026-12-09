import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Element {
	export interface Resource<G extends GrammarMap, K extends Under<'element.resource'> = 'element.resource'> extends SubKindOf<V.Element<G, K>> {
		readonly $path: K;
		readonly target?: Slot<
			G,
			K,
			'target',
			| V.Expression.Any<G>
			| V.Identifier.Any<G>
			| V.Pattern.Any<G>
			| V.Literal.Any<G>
		>;
		readonly value: Slot<
			G,
			K,
			'value',
			| V.Expression.Any<G>
			| V.Identifier.Any<G>
			| V.Literal.Any<G>
			| V.Pattern.Any<G>
		>;
	}
}
