import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Identifier {
	export interface Computed<G extends GrammarMap, K extends Under<'identifier.computed'> = 'identifier.computed'> extends SubKindOf<V.Identifier<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
	}
}
