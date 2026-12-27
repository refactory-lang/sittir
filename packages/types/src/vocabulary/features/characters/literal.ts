import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Literal {
	export interface Character<G extends GrammarMap, K extends Under<'literal.character'> = 'literal.character'> extends SubKindOf<V.Literal<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly byte?: Modifier;
		readonly content?: Slot<G, K, 'content', string | V.Literal.String.Escape<G>>;
	}
}
