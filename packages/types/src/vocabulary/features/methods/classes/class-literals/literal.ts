import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Literal {
	export interface Class<G extends GrammarMap, K extends Under<'literal.class'> = 'literal.class'> extends SubKindOf<V.Literal<G, K>> {
		readonly $path: K;
		readonly type: Slot<G, K, 'type', V.Type.Any<G>>;
	}
}
