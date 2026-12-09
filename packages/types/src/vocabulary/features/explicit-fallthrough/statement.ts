import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Fallthrough<G extends GrammarMap, K extends Under<'statement.fallthrough'> = 'statement.fallthrough'> extends SubKindOf<V.Statement<G, K>> {
		readonly $path: K;
	}
}
