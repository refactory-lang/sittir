import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export namespace Loop {
		export namespace ForEach {
			export interface Enumerate<G extends GrammarMap, K extends Under<'statement.loop.for_each.enumerate'> = 'statement.loop.for_each.enumerate'> extends SubKindOf<V.Statement.Loop.ForEach<G, K>> {
				readonly $path: K;
			}
		}
	}
}
