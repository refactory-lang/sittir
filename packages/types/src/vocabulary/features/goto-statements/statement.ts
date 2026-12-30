import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Goto<G extends GrammarMap, K extends Under<'statement.goto'> = 'statement.goto'> extends SubKindOf<V.Statement<G, K>> {
		readonly $path: K;
		readonly label: Slot<G, K, 'label', V.Identifier.Simple<G> | V.Identifier.Label<G>>;
	}
}
