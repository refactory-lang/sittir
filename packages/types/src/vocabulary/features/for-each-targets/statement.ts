import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export namespace Loop {
		export interface ForEach<G extends GrammarMap, K extends Under<'statement.loop.for_each'> = 'statement.loop.for_each'> {
			readonly iterable?: Slot<G, K, 'iterable', V.Expression.Any<G>>;
			readonly target?: Slot<G, K, 'target', V.Declaration.Any<G> | V.Pattern.AnyWithExpression<G>>;
		}
	}
}
