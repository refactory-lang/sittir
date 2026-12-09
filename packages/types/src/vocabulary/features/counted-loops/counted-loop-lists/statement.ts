import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Statement {
	export namespace Loop {
		export interface Counted<G extends GrammarMap, K extends Under<'statement.loop.counted'> = 'statement.loop.counted'> {
			readonly increments?: Slot<G, K, 'increments', V.Expression.Any<G>>[];
			readonly initializers?: Slot<G, K, 'initializers', V.Declaration.Any<G> | V.Expression.Any<G>>[];
		}
	}
}
